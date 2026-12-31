import Link from "next/link";
import { Calculator, ChevronRight, HandCoins } from "lucide-react";
import { api } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import type { FundLoanList, Loan, MyUpadRequests, UpadPaymentClaim } from "@/lib/types";
import { ActionButton } from "@/components/app/action-button";
import { ProgressBar, SectionTitle } from "@/components/app/bits";
import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { RequestUpadDialog } from "@/features/fund-loans/request-upad-dialog";
import { getMyMember, MyFrame, NotLinked, Rows } from "@/features/my/frame";
import { PaymentRequestDialog } from "@/features/my/payment-request";
import { GuarantorChip } from "@/features/guarantor/chip";
import { MyGuarantees } from "@/features/guarantor/my-guarantees";
import { GuarantorDialog } from "@/features/guarantor/pick-guarantor";
import { ReadyChip } from "@/features/fund-loans/ready-chip";
import { formatDate, formatDayOf } from "@/lib/format";
import { getT } from "@/i18n/server";
import { monthName } from "@/i18n/core";
import { cn } from "@/lib/utils";

export const metadata = { title: "My upad" };

/** My upad: what I owe and the interest due now, asking for more, and what the admin hasn't answered yet. */
export default async function MyUpadPage({ params, searchParams }: PageProps<"/org/[orgId]/my/upad">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const base = `/orgs/${orgId}/me`;
  const [me, org, { t, lang }] = await Promise.all([getMyMember(orgId), getOrg(orgId), getT()]);
  if (!me.linked) return <NotLinked />;
  const [upads, reqs, claims, loans, money] = await Promise.all([api<FundLoanList>(`${base}/fund-loans`), api<MyUpadRequests>(`${base}/upad-requests`), api<UpadPaymentClaim[]>(`${base}/upad-payments`), api<Loan[]>(`${base}/loans`), getMoney(orgId)]);
  const live = org.status === "active";
  const waiting = reqs.items.find((r) => r.status === "pending");
  const canRequest = reqs.allowRequests && live && !waiting;
  const mine = upads.items.filter((l) => l.status !== "cancelled").sort((a, b) => Number(b.status === "active") - Number(a.status === "active"));
  const x = upads.totals;
  const due = x.interestDuePaise + (x.installmentDuePaise ?? 0);
  const advance = mine[0]?.memberAdvancePaise ?? 0;
  return (
    <MyFrame orgId={orgId} tab="upad" title={t("mine.tUpad")}>
      <section aria-label={t("mine.tUpad")} className="bg-hero-warm mb-4 rounded-3xl p-5 shadow-lg shadow-indigo-950/15">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-white/85">{t("mine.upadLeft")}</p>
            <p className="text-4xl font-extrabold tracking-tight tabular-nums">{money.short(x.outstandingPaise)}</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-3.5 py-2 text-right">
            <p className="text-[11px] text-white/85">{t("mine.toPay")}</p>
            <p className="text-xl font-bold tabular-nums">{money.short(due)}</p>
          </div>
        </div>
        {(live && x.activeLoans > 0) || canRequest ? (
          <div className="mt-4 flex flex-wrap gap-2 [&_button]:h-11">
            {live && x.activeLoans > 0 && <PaymentRequestDialog methods={org.settings.paymentMethods} purpose="upad" label={t("mine.payUpad")} triggerClassName="bg-gold font-bold text-gold-foreground hover:bg-gold/90" />}
            {canRequest && <RequestUpadDialog availablePaise={reqs.availablePaise} upadOutPaise={reqs.upadOutPaise} waiting={reqs.waiting} guarantorMode={reqs.guarantorMode} defaultOpen={sp.new === "1"} />}
          </div>
        ) : null}
        <p className="mt-3 text-xs text-white/85">
          {t("my.available")} <b className="tabular-nums">{money.short(reqs.availablePaise)}</b>
        </p>
      </section>
      {advance > 0 && <p className="mb-4 rounded-2xl bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-800 ring-1 ring-emerald-500/25">{t("pay.advanceYou", { amount: money.fmt(advance) })}</p>}

      <MyGuarantees orgId={orgId} money={money} live={live} />

      {/* the request that waits: its place in the queue, and when its turn can come */}
      {waiting?.queue && (
        <section aria-label={t("uq.place", { n: waiting.queue.place, of: waiting.queue.of })} className="mb-4 rounded-2xl bg-card p-4 shadow-card ring-2 ring-orange-400/40">
          <div className="flex items-center gap-3.5">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-extrabold text-primary-foreground tabular-nums">{waiting.queue.place}</span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold">{t("uq.place", { n: waiting.queue.place, of: waiting.queue.of })}</p>
              {waiting.queue.aheadPaise > 0 && <p className="text-[13px] text-muted-foreground">{t("uq.placeSub", { amount: money.short(waiting.queue.aheadPaise) })}</p>}
            </div>
          </div>
          <ReadyChip q={waiting.queue} t={t} className="mt-3" />
          {!waiting.queue.readyNow && waiting.queue.readyOn && <p className="mt-1.5 text-xs text-muted-foreground">{t("uq.guide")}</p>}
          {reqs.guarantorMode && reqs.guarantorMode !== "off" && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
              {waiting.guarantor ? <GuarantorChip g={waiting.guarantor} t={t} /> : <span className="text-sm">{t(reqs.guarantorMode === "required" ? "guar.needOne" : "guar.noneYet")}</span>}
              {live && waiting.guarantor?.status !== "agreed" && <GuarantorDialog path={`/orgs/${orgId}/me/upad-requests/${waiting._id}/guarantor`} current={waiting.guarantor?.memberId} trigger={t(waiting.guarantor ? "guar.askOther" : "guar.name")} variant="ghost" note={t("guar.askNote")} />}
            </div>
          )}
          {(waiting.passedBy ?? []).map((p) => (
            <p key={p.at} className="mt-2.5 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-warning-ink">
              <b>{t("uq.passed", { date: formatDayOf(p.at) })}</b>
              <span className="block">{t("uq.passedSub", { reason: p.reason })}</span>
            </p>
          ))}
        </section>
      )}

      {(reqs.items.length > 0 || claims.length > 0) && (
        <section className="mb-5">
          {waiting && <SectionTitle>{t("my.waitingApproval")}</SectionTitle>}
          <Rows>
            {reqs.items.map((r) => (
              <li key={r._id} className="flex items-center justify-between gap-2 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{t("my.requestFor", { amount: money.fmt(r.amountPaise) })}</span>
                  <span className="block text-xs text-muted-foreground">{[formatDate(r.createdAt), r.purpose].filter(Boolean).join(" · ")}</span>
                  {r.status === "rejected" && r.decisionReason && <span className="block text-xs text-destructive">{t("my.notApproved", { reason: r.decisionReason })}</span>}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <StatusBadge status={r.status} />
                  {r.status === "pending" && (
                    <ActionButton path={`/orgs/${orgId}/me/upad-requests/${r._id}/cancel`} size="xs" variant="ghost" successMessage={t("my.requestCancelled")} confirm={{ title: t("my.cancelRequest"), confirmLabel: t("my.cancelRequestBtn") }}>
                      {t("my.cancel")}
                    </ActionButton>
                  )}
                </span>
              </li>
            ))}
            {claims.map((c) => (
              <li key={c._id} className="flex items-center justify-between gap-2 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{t("my.paidOn", { amount: money.fmt(c.interestPaise + c.principalPaise), number: c.loanNumber || t("pay.allUpads") })}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[formatDate(c.date), c.interestPaise > 0 && t("my.interestX", { amount: money.fmt(c.interestPaise) }), c.principalPaise > 0 && t("my.upadReturnedX", { amount: money.fmt(c.principalPaise) })].filter(Boolean).join(" · ")}
                  </span>
                  {c.status === "rejected" && c.rejectedReason && <span className="block text-xs text-destructive">{t("my.notVerified", { reason: c.rejectedReason })}</span>}
                </span>
                <StatusBadge status={c.status} />
              </li>
            ))}
          </Rows>
        </section>
      )}

      {mine.length === 0 && loans.length === 0 ? (
        <EmptyState icon={<HandCoins />} title={t("mine.upadNone")} description={t("mine.upadNoneSub")} />
      ) : (
        <ul className="flex flex-col gap-3">
          {mine.map((l) => {
            const back = l.principalPaise - l.outstandingPaise;
            const figures: [string, number, string?][] = [
              [t("mine.taken"), l.principalPaise],
              [t("mine.returned"), back],
              [t("mine.interestPaid"), l.interestPaidPaise],
            ];
            return (
              <li key={l._id}>
                <Link href={`/org/${orgId}/fund-loans/${l._id}`} className="block rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06] active:bg-muted/50">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg leading-tight font-bold tabular-nums">{money.short(l.outstandingPaise)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t("my.rateMonth", { rate: l.monthlyRate })} · {t("mine.since", { date: formatDate(l.date) })} · {l.number}
                        {l.guarantor && <> · {t("guar.is", { name: l.guarantor.name })}</>}
                      </span>
                    </span>
                    {l.status !== "active" && <StatusBadge status={l.status} />}
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </span>
                  <ProgressBar value={l.principalPaise ? (back / l.principalPaise) * 100 : 0} className="mt-3 h-2" barClassName="bg-emerald-500" label={t("mine.returned")} />
                  <span className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    {figures.map(([k, v]) => (
                      <span key={k}>
                        <span className="block text-[11px] text-muted-foreground">{k}</span>
                        <b className="tabular-nums">{money.short(v)}</b>
                      </span>
                    ))}
                  </span>
                  {l.status === "active" && (
                    <span className={cn("mt-3 block rounded-xl px-3 py-2 text-sm", l.interestDuePaise > 0 ? "bg-amber-500/12 text-warning-ink" : "bg-emerald-500/8 text-emerald-800")}>
                      {l.interestDuePaise > 0 ? (
                        <>
                          <b>{t("mine.interest")}: {money.fmt(l.interestDuePaise)}</b>
                          {l.unpaidMonths.length > 0 && <span className="block text-xs">{t("mine.unpaid", { months: l.unpaidMonths.map((m) => monthName(lang, m, "short")).join(", ") })}</span>}
                        </>
                      ) : (
                        t("mine.nextInterest", { amount: money.fmt(l.nextInterestPaise) })
                      )}
                      {l.installment && (
                        <span className="block text-xs">
                          {t("upad.installmentProgress", { paid: l.installment.paidCount, n: l.installment.count })}
                          {l.installment.duePaise > 0 && <> · {t("upad.installmentDueNow", { amount: money.fmt(l.installment.duePaise) })}</>}
                        </span>
                      )}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {loans.length > 0 && (
        <section className="mt-5">
          <SectionTitle>{t("my.tabLoans")}</SectionTitle>
          <Rows>
            {loans.map((l) => (
              <li key={l._id}>
                <Link href={`/org/${orgId}/my/loans/${l._id}`} className="flex items-center justify-between gap-2 px-3.5 py-3 active:bg-muted">
                  <span>
                    <span className="block font-semibold">{l.loanNumber}</span>
                    <span className="block text-xs text-muted-foreground">{t("my.loanRate", { rate: l.annualRate, amount: money.fmt(l.outstandingPrincipalPaise) })}</span>
                  </span>
                  <StatusBadge status={l.status} />
                </Link>
              </li>
            ))}
          </Rows>
        </section>
      )}
      <Link href={`/org/${orgId}/tools/upad-calculator`} className="mt-5 flex min-h-12 items-center gap-3 rounded-2xl bg-card px-3.5 text-[0.9375rem] font-semibold text-primary shadow-card ring-1 ring-foreground/[0.06] active:bg-muted">
        <Calculator className="size-5" /> <span className="flex-1">{t("mine.tCalc")}</span> <ChevronRight className="size-5 text-muted-foreground" />
      </Link>
    </MyFrame>
  );
}
