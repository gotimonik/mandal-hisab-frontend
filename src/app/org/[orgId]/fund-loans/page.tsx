import { MoreMenu } from "@/components/app/more-menu";
import Link from "next/link";
import { Calculator, HandCoins, Link2, Scale } from "lucide-react";
import { api, qs } from "@/lib/server/api";
import { can, getAccounts, getActiveMembers, getOrg, getMoney } from "@/lib/server/data";
import type { FundLoanList, UpadPaymentClaim, UpadRequest } from "@/lib/types";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { TableWrap } from "@/components/app/table-wrap";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { METHOD_LABEL, formatDate, label } from "@/lib/format";
import { MemberAvatar } from "@/components/app/bits";
import { GiveLoanDialog } from "@/features/fund-loans/give-loan-dialog";
import { LoanPaymentDialog } from "@/features/fund-loans/loan-payment-dialog";
import { ReceiveInterestDialog } from "@/features/fund-loans/receive-interest-dialog";
import { MoveUpDialog } from "@/features/fund-loans/move-up-dialog";
import { GuarantorChip } from "@/features/guarantor/chip";
import { GuarantorDialog } from "@/features/guarantor/pick-guarantor";
import { ReadyChip } from "@/features/fund-loans/ready-chip";
import { ApproveRequestDialog } from "@/features/fund-loans/approve-request-dialog";
import { ActionButton } from "@/components/app/action-button";
import { Card } from "@/components/ui/card";
import { getT } from "@/i18n/server";

export const metadata = { title: "Upad" };

const TABS = [
  ["active", "upad.tabActive"],
  ["due", "upad.interestDue"],
  ["closed", "upad.tabClosed"],
  ["all", "common.all"],
] as const;

export default async function FundLoansPage({ params, searchParams }: PageProps<"/org/[orgId]/fund-loans">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const status = typeof sp.status === "string" && ["active", "due", "closed", "all"].includes(sp.status) ? sp.status : "active";
  const [org, data] = await Promise.all([getOrg(orgId), api<FundLoanList>(`/orgs/${orgId}/fund-loans${qs({ status: status === "due" ? "active" : status })}`)]);
  // getOrg is already in flight above (and cached), so this resolves without a second wait
  const money = await getMoney(orgId);
  const live = org.status === "active";
  const canGive = can(org, "withdrawals.record") && live;
  const canCollect = can(org, "payments.record") && live;
  /** members with more than one active upad get "Receive interest" for all of them at once, while any is due */
  const activeCount = new Map<string, number>();
  for (const l of data.items) if (l.status === "active") activeCount.set(l.memberId, (activeCount.get(l.memberId) ?? 0) + 1);
  const dueOf = new Map<string, number>();
  for (const l of data.items) if (l.status === "active") dueOf.set(l.memberId, (dueOf.get(l.memberId) ?? 0) + l.interestDuePaise);
  const several = (l: { memberId: string; status: string }) => l.status === "active" && (activeCount.get(l.memberId) ?? 0) > 1 && (dueOf.get(l.memberId) ?? 0) > 0;
  /** "Interest due": running upads with interest still to collect */
  const shown = status === "due" ? data.items.filter((l) => l.interestDuePaise > 0) : data.items;
  // everything else in one parallel batch
  const [members, accounts, requests, claims] = await Promise.all([
    canGive ? getActiveMembers(orgId) : Promise.resolve([]),
    canGive ? getAccounts(orgId) : Promise.resolve([]),
    canGive ? api<{ items: UpadRequest[]; availablePaise: number; upadOutPaise?: number }>(`/orgs/${orgId}/upad-requests`) : Promise.resolve({ items: [] as UpadRequest[], availablePaise: 0, upadOutPaise: 0 }),
    can(org, "payments.view") ? api<UpadPaymentClaim[]>(`/orgs/${orgId}/upad-payments`) : Promise.resolve([] as UpadPaymentClaim[]),
  ]);
  const canVerify = can(org, "payments.verify") && live;
  const gMode = org.settings.fundLoans.guarantor ?? "off";
  const t = data.totals;
  const { t: tr } = await getT();
  return (
    <>
      <PageHeader
        title={tr("upad.title")}
        description={tr("upad.desc")}
        actions={
          <>
            {canGive ? (
              <GiveLoanDialog
                members={members.map((m) => ({ _id: m._id, name: m.name, membershipNumber: m.membershipNumber }))}
                accounts={accounts.filter((a) => a.isActive).sort((a, b) => (a.type === "cash" ? -1 : 0) - (b.type === "cash" ? -1 : 0)).map((a) => ({ _id: a._id, name: a.name, balancePaise: a.balancePaise }))}
                defaultRate={data.defaultMonthlyRate}
                installments={data.installments}
                interestCycle={data.interestCycle}
                guarantorMode={gMode}
                defaultOpen={sp.new === "1"}
              />
            ) : null}
            <MoreMenu
              items={[
                { key: "calc", label: tr("ucalc.button"), icon: <Calculator />, href: `/org/${orgId}/tools/upad-calculator` },
                can(org, "org.settings.manage") && { key: "reshare", label: tr("reshare.menu"), icon: <Scale />, href: `/org/${orgId}/fund-loans/reshare` },
              ]}
            />
          </>
        }
      />
      <section aria-label={tr("ax.upadTotals")} className="bg-hero-warm relative mb-5 overflow-hidden rounded-3xl p-5 shadow-lg shadow-indigo-950/20">
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-white/85">{tr("upad.givenOut")}</p>
            <p className="text-3xl font-extrabold tracking-tight tabular-nums">
              <Money paise={t.outstandingPaise} short />
            </p>
            <p className="text-sm text-white/85">
              {tr("upad.activeRate", { n: t.activeLoans, rate: data.defaultMonthlyRate })}
            </p>
          </div>
          <HandCoins className="size-9 opacity-80" />
        </div>
        <div className="relative mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white/15 px-3 py-2">
            <p className="text-[11px] text-white/85">{tr("upad.interestDue")}</p>
            <p className="text-lg font-bold tabular-nums">
              <Money paise={t.interestDuePaise} short />
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-2">
            <p className="text-[11px] text-white/85">{tr("upad.interestReceived")}</p>
            <p className="text-lg font-bold tabular-nums">
              <Money paise={t.interestPaidPaise} short />
            </p>
          </div>
        </div>
      </section>
      {claims.length > 0 && (
        <section className="mb-5" aria-label={tr("ax.upadVerify")}>
          <h2 className="mb-1 text-base font-bold">{tr("upad.toVerify", { n: claims.length })}</h2>
          <p className="mb-2 text-sm text-muted-foreground">{tr("upad.toVerifyDesc")}</p>
          <Card className="divide-y gap-0 p-0 ring-2 ring-orange-400/40">
            {claims.map((x) => (
              <div key={x._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {x.member?.name ?? tr("common.member")} · {x.loanNumber || tr("pay.allUpads")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {x.interestPaise > 0 && tr("upad.claimInterest", { amount: money.fmt(x.interestPaise) })}
                    {x.interestPaise > 0 && x.principalPaise > 0 && " + "}
                    {x.principalPaise > 0 && tr("upad.claimUpad", { amount: money.fmt(x.principalPaise) })}
                    {" · "}
                    {formatDate(x.date)} · {label(METHOD_LABEL, x.method)}
                    {x.reference ? ` · ${tr("upad.ref", { ref: x.reference })}` : ""}
                    {x.notes ? ` · ${x.notes}` : ""}
                  </p>
                </div>
                {x.alreadyRecorded && (
                  <p className="w-full rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 sm:order-last dark:text-emerald-200">
                    {tr("upad.alreadyRecorded", { date: formatDate(x.alreadyRecorded.date), amount: [x.alreadyRecorded.interestPaise ? tr("upad.recInterest", { amount: money.fmt(x.alreadyRecorded.interestPaise) }) : "", x.alreadyRecorded.principalPaise ? tr("upad.recUpad", { amount: money.fmt(x.alreadyRecorded.principalPaise) }) : ""].filter(Boolean).join(" + ") })}
                  </p>
                )}
                {canVerify && x.alreadyRecorded ? (
                  <div className="flex gap-1">
                    <ActionButton path={`/orgs/${orgId}/upad-payments/${x._id}/settle`} size="xs" variant="default" successMessage={tr("upad.closedMatched")} confirm={{ title: tr("upad.closeConfirm"), description: tr("upad.closeConfirmDesc"), confirmLabel: tr("upad.alreadyRecordedBtn") }}>
                      {tr("upad.alreadyRecordedBtn")}
                    </ActionButton>
                  </div>
                ) : canVerify && (
                  <div className="flex gap-1">
                    <ActionButton path={`/orgs/${orgId}/upad-payments/${x._id}/reject`} size="xs" variant="ghost" successMessage={tr("upad.payRejected")} confirm={{ title: tr("upad.rejectPayConfirm"), reason: "required", reasonLabel: tr("upad.reasonShown"), destructive: true, confirmLabel: tr("common.reject") }}>
                      {tr("common.reject")}
                    </ActionButton>
                    <ActionButton path={`/orgs/${orgId}/upad-payments/${x._id}/verify`} size="xs" variant="default" successMessage={tr("upad.verified")} confirm={{ title: tr("upad.verifyConfirm", { name: x.member?.name ?? tr("common.member"), amount: money.fmt(x.interestPaise + x.principalPaise) }), description: tr("upad.verifyDesc"), confirmLabel: tr("common.verify") }}>
                      {tr("common.verify")}
                    </ActionButton>
                  </div>
                )}
              </div>
            ))}
          </Card>
        </section>
      )}
      {requests.items.length > 0 && (
        <section className="mb-5" aria-label={tr("ax.upadRequests")}>
          <h2 className="mb-1 text-base font-bold">{tr("uq.title", { n: requests.items.length })}</h2>
          <p className="mb-2 text-sm text-muted-foreground">
            {tr("upad.availableNow")} <Money paise={requests.availablePaise} className="font-medium text-foreground" />. {tr("uq.desc")}
          </p>
          <ol className="divide-y overflow-hidden rounded-2xl bg-card text-sm shadow-card ring-2 ring-orange-400/40">
            {requests.items.map((r, i) => {
              const name = r.member?.name ?? tr("common.member");
              const before = requests.items.slice(0, i).map((x) => x.member?.name ?? tr("common.member"));
              return (
                <li key={r._id} className="px-3.5 py-3">
                  <div className="flex items-start gap-3">
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[0.9375rem] font-bold tabular-nums ${i === 0 ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"}`}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-[0.9375rem] font-semibold">{name}</span>
                        <Money paise={r.amountPaise} short className="text-base font-bold" />
                      </p>
                      <p className="text-[13px] text-muted-foreground">
                        {r.purpose ? `${r.purpose} · ` : ""}{tr("upad.asked", { date: formatDate(r.createdAt) })}
                        {r.member?.balancePaise !== undefined ? tr("upad.savingsX", { amount: money.short(r.member.balancePaise) }) : null}
                      </p>
                      {r.moved && <p className="mt-0.5 text-[13px] text-warning-ink">{tr("uq.moved", { from: r.moved.from, to: r.moved.to, reason: r.moved.reason })}</p>}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {r.queue ? <ReadyChip q={r.queue} t={tr} /> : !r.withinAvailable && <span className="text-xs text-destructive">{tr("upad.moreThanCash")}</span>}
                        {r.guarantor && <GuarantorChip g={r.guarantor} t={tr} />}
                        {!r.guarantor && gMode === "required" && <span className="rounded-full bg-amber-500/12 px-2 py-1 text-xs font-semibold text-warning-ink">{tr("guar.needOne")}</span>}
                        {r.via === "link" && (
                          <span title={tr("upad.viaLinkHint")} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                            <Link2 className="size-3" /> {tr("upad.viaLink")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {live && (
                    <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                      <ActionButton path={`/orgs/${orgId}/upad-requests/${r._id}/reject`} size="sm" variant="ghost" className="text-destructive" successMessage={tr("upad.reqRejected")} confirm={{ title: tr("upad.rejectReqConfirm", { name }), reason: "required", reasonLabel: tr("upad.reasonShown"), destructive: true, confirmLabel: tr("common.reject") }}>
                        {tr("common.reject")}
                      </ActionButton>
                      {gMode !== "off" && r.guarantor?.status !== "agreed" && (
                        <GuarantorDialog
                          path={`/orgs/${orgId}/upad-requests/${r._id}/guarantor`}
                          members={members.filter((m) => m._id !== r.memberId).map((m) => ({ _id: m._id, name: m.name }))}
                          current={r.guarantor?.memberId}
                          trigger={tr(r.guarantor && r.guarantor.status === "asked" && r.guarantor.usesApp === false ? "guar.note" : r.guarantor ? "guar.change" : "guar.name")}
                          variant="ghost"
                          note={tr("guar.adminNote")}
                        />
                      )}
                      {i > 0 && r.queue && <MoveUpDialog requestId={r._id} name={name} before={before} />}
                      <ApproveRequestDialog requestId={r._id} memberName={name} amountPaise={r.amountPaise} defaultRate={data.defaultMonthlyRate} installments={data.installments} earlier={r.queue ? before : []} guarantorNote={gMode === "required" && r.guarantor?.status !== "agreed" ? "needed" : r.guarantor?.status === "asked" ? "waiting" : undefined} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/org/${orgId}/fund-loans${qs({ status: k })}`} aria-current={status === k ? "page" : undefined} className={`rounded-full px-3.5 py-2 font-semibold ${status === k ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30" : "bg-card text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground"}`}>
            {tr(l)}
          </Link>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<HandCoins />} title={status === "due" ? tr("upad.noneDue") : status === "active" ? tr("upad.none") : tr("upad.noneAll")} description={status === "due" ? tr("upad.noneDueDesc") : tr("upad.noneDesc")} />
      ) : (
        <>
        <ul className="flex flex-col gap-2 md:hidden" aria-label={tr("upad.title")}>
          {shown.map((l) => (
            <li key={l._id} className="rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]">
              <Link href={`/org/${orgId}/fund-loans/${l._id}`} className="flex items-center gap-3">
                <MemberAvatar name={l.member?.name ?? "?"} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{l.member?.name ?? "—"}</span>
                  <span className="block truncate font-mono text-[11px] text-muted-foreground">{l.number}</span>
                </span>
                {l.status !== "active" && <StatusBadge status={l.status} />}
              </Link>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-muted/60 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">{tr("common.outstanding")}</p>
                  <p className="font-bold tabular-nums"><Money paise={l.outstandingPaise} short /></p>
                  <p className="text-[11px] text-muted-foreground">{tr("upad.since", { rate: l.monthlyRate, date: formatDate(l.date) })}</p>
                  {l.installment && <p className="text-[11px] text-muted-foreground">{tr("upad.installmentProgress", { paid: l.installment.paidCount, n: l.installment.count })}</p>}
                  {(l.installment?.duePaise ?? 0) > 0 && <p className="text-[11px] font-medium text-warning-ink">{tr("upad.installmentDueNow", { amount: money.fmt(l.installment!.duePaise) })}</p>}
                </div>
                <div className={`rounded-xl px-3 py-2 ${l.interestDuePaise > 0 ? "bg-amber-500/12" : "bg-muted/60"}`}>
                  <p className="text-[11px] text-muted-foreground">{tr("common.interestDue")}</p>
                  <p className={`font-bold tabular-nums ${l.interestDuePaise > 0 ? "text-warning-ink" : ""}`}><Money paise={l.interestDuePaise} short /></p>
                  <p className="text-[11px] text-muted-foreground">{l.unpaidMonths.length > 1 ? tr("upad.monthsUnpaid", { n: l.unpaidMonths.length }) : l.unpaidMonths.length === 1 ? tr("upad.oneMonthUnpaid") : tr("common.nothingDue")}</p>
                  {(l.memberAdvancePaise ?? 0) > 0 && <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">{tr("upad.advanceShort", { amount: money.fmt(l.memberAdvancePaise!) })}</p>}
                </div>
              </div>
              {canCollect && l.status === "active" && (
                <div className="mt-3 flex gap-2 [&>*]:flex-1 [&_button]:w-full">
                  {several(l) && <ReceiveInterestDialog methods={org.settings.paymentMethods} memberId={l.memberId} memberName={l.member?.name ?? "member"} size="sm" />}
                  <LoanPaymentDialog methods={org.settings.paymentMethods} reported={claims.filter((x) => x.loanId === l._id && !x.alreadyRecorded)} loanId={l._id} number={l.number} memberName={l.member?.name ?? "member"} interestDuePaise={l.interestDuePaise} outstandingPaise={l.outstandingPaise} installmentDuePaise={l.installment?.duePaise ?? 0} size="sm" label={tr("upad.receivePayment")} />
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="hidden md:block">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("upad.colUpad")}</TableHead>
                <TableHead className="hidden sm:table-cell">{tr("common.member")}</TableHead>
                <TableHead className="text-right">{tr("common.outstanding")}</TableHead>
                <TableHead className="hidden text-right sm:table-cell">{tr("upad.colRate")}</TableHead>
                <TableHead className="text-right">{tr("common.interestDue")}</TableHead>
                <TableHead className="hidden sm:table-cell">{tr("common.status")}</TableHead>
                <TableHead className="hidden text-right sm:table-cell" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((l) => (
                <TableRow key={l._id}>
                  <TableCell>
                    <Link href={`/org/${orgId}/fund-loans/${l._id}`} className="font-mono text-xs font-medium text-primary hover:underline">
                      {l.number}
                    </Link>
                    <div className="font-medium sm:hidden">{l.member?.name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {tr("upad.onDate", { amount: money.fmt(l.principalPaise), date: formatDate(l.date) })}
                      <span className="sm:hidden"> · {l.monthlyRate}%{l.status !== "active" ? ` · ${l.status}` : ""}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden font-medium sm:table-cell">{l.member?.name ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    <Money paise={l.outstandingPaise} />
                    {l.installment && <div className="text-xs text-muted-foreground">{tr("upad.installmentProgress", { paid: l.installment.paidCount, n: l.installment.count })}</div>}
                    {(l.installment?.duePaise ?? 0) > 0 && <div className="text-xs font-medium text-warning-ink">{tr("upad.installmentDueNow", { amount: money.fmt(l.installment!.duePaise) })}</div>}
                  </TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{l.monthlyRate}%</TableCell>
                  <TableCell className="text-right">
                    <Money paise={l.interestDuePaise} className={l.interestDuePaise > 0 ? "font-medium text-warning-ink" : "text-muted-foreground"} />
                    {l.unpaidMonths.length > 1 && <div className="text-xs text-muted-foreground">{tr("upad.monthsN", { n: l.unpaidMonths.length })}</div>}
                    {(l.memberAdvancePaise ?? 0) > 0 && <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{tr("upad.advanceShort", { amount: money.fmt(l.memberAdvancePaise!) })}</div>}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge status={l.status} />
                  </TableCell>
                  <TableCell className="hidden text-right sm:table-cell">
                    <div className="flex justify-end gap-1">
                      {canCollect && several(l) && <ReceiveInterestDialog methods={org.settings.paymentMethods} memberId={l.memberId} memberName={l.member?.name ?? "member"} size="xs" />}
                      {canCollect && l.status === "active" && <LoanPaymentDialog methods={org.settings.paymentMethods} reported={claims.filter((x) => x.loanId === l._id && !x.alreadyRecorded)} loanId={l._id} number={l.number} memberName={l.member?.name ?? "member"} interestDuePaise={l.interestDuePaise} outstandingPaise={l.outstandingPaise} installmentDuePaise={l.installment?.duePaise ?? 0} size="xs" label={tr("upad.receive")} />}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        </div>
        </>
      )}
    </>
  );
}
