import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Calculator, CalendarDays, CheckCircle2, ChevronRight, Clock, FileText, HandCoins, PiggyBank, ReceiptText, Vote } from "lucide-react";
import { api } from "@/lib/server/api";
import type { MyUpadRequests, Org, Paged, Payment, UpadPaymentClaim } from "@/lib/types";
import type { Tone } from "@/lib/tones";
import { IconChip, SectionTitle } from "@/components/app/bits";
import { EmptyState } from "@/components/app/empty-state";
import { OrgLogo } from "@/components/app/org-logo";
import { PageHeader } from "@/components/app/page-header";
import { PushStatus } from "@/components/app/push-status";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { WhatsNew } from "@/components/app/whats-new";
import { StatusBadge } from "@/components/app/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { GuarantorAsked } from "@/features/guarantor/my-guarantees";
import { VoteWaiting } from "@/features/votes/vote-waiting";
import { NextMeeting } from "@/features/meetings/next-meeting";
import { Rows } from "@/features/my/frame";
import type { MySchemeRow } from "@/features/my/my-schemes";
import { PaymentRequestDialog } from "@/features/my/payment-request";
import type { MyShare } from "@/features/my/share-today";
import { PersonalHisabCard } from "@/features/personal/personal-card";
import { getT } from "@/i18n/server";
import { moneyFmt } from "@/lib/currency";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE_TEXT = { bad: "text-destructive", good: "text-success", none: "" };

/** A member's home: what to pay now, their own figures, and one tap to everything else. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function MemberDashboard({ orgId, data, org }: { orgId: string; data: any; org: Org }) {
  const { t } = await getT();
  const money = moneyFmt(org.settings.currency);
  if (!data.linked) {
    return (
      <>
        <PageHeader title={org.name} />
        <EmptyState
          title={t("mdash.notLinked")}
          description={t("mdash.notLinkedDesc")}
          action={org.contactPhone ? <WhatsAppButton phone={org.contactPhone} text={t("mdash.linkAsk", { mandal: org.name })} label={t("mdash.tellAdmin")} size="default" /> : undefined}
        />
        {/* meanwhile: what everyone in the Mandal can see */}
        <div className="mt-4" />
        <Rows label={t("go.gMandal")}>
          {[
            { href: `/org/${orgId}/mandal`, label: t("mine.tMandal"), icon: <Building2 />, tone: "indigo" as const },
            { href: `/org/${orgId}/meetings`, label: t("meetings.title"), icon: <CalendarDays />, tone: "sky" as const },
            { href: `/org/${orgId}/votes`, label: t("vote.title"), icon: <Vote />, tone: "violet" as const },
          ].map((x) => (
            <li key={x.href}>
              <Link href={x.href} className="flex min-h-14 items-center gap-3 px-3.5 text-[0.9375rem] font-semibold active:bg-muted">
                <IconChip tone={x.tone} size="sm">
                  {x.icon}
                </IconChip>
                <span className="flex-1">{x.label}</span>
                <ChevronRight className="size-5 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </Rows>
        <div className="mt-4">
          <PersonalHisabCard />
        </div>
      </>
    );
  }
  const me = `/orgs/${orgId}/me`;
  // extras: the home must open even when one of them fails
  const [share, reported, upads, claims] = await Promise.all([
    api<MyShare | null>(`${me}/share`).catch(() => null),
    api<Paged<Payment>>(`${me}/payments?status=pending&pageSize=5`).catch(() => null),
    api<MyUpadRequests>(`${me}/upad-requests`).catch(() => null),
    api<UpadPaymentClaim[]>(`${me}/upad-payments`).catch(() => null),
  ]);
  const base = `/org/${orgId}`;
  const live = org.status === "active";
  const fl = data.fundLoans;
  const interest = Math.max(0, (fl?.interestDuePaise ?? 0) - (fl?.advancePaise ?? 0));
  const dues = [
    { key: "hapta", label: t("mine.hapta"), paise: data.totals.outstandingPaise as number, href: `${base}/my/hapta` },
    { key: "interest", label: t("mine.interest"), paise: interest, href: `${base}/my/upad` },
    { key: "installment", label: t("mine.installment"), paise: (fl?.installmentDuePaise ?? 0) as number, href: `${base}/my/upad` },
  ].filter((d) => d.paise > 0);
  const toPay = dues.reduce((s, d) => s + d.paise, 0);
  const next = data.nextInstallment as { dueDate: string; amountPaise: number } | null;
  const waiting: { key: string; text: string; date: string; href: string; sub?: string }[] = [
    ...(reported?.items ?? []).map((p) => ({ key: p._id, text: t("mine.wPay", { amount: money.short(p.amountPaise) }), date: p.date, href: `${base}/my/payments?show=reported` })),
    ...(claims ?? []).filter((c) => c.status === "pending").map((c) => ({ key: c._id, text: t("mine.wPay", { amount: money.short(c.interestPaise + c.principalPaise) }), date: c.date, href: `${base}/my/upad` })),
    ...(upads?.items ?? []).filter((r) => r.status === "pending").map((r) => ({ key: r._id, text: t("mine.wUpad", { amount: money.short(r.amountPaise) }), date: r.createdAt, href: `${base}/my/upad`, sub: r.queue ? [t("uq.place", { n: r.queue.place, of: r.queue.of }), r.queue.readyNow ? t("uq.readyNow") : r.queue.readyOn ? t("uq.readyOn", { date: formatDate(r.queue.readyOn) }) : null].filter(Boolean).join(" · ") : undefined })),
  ];
  const ahead = ((data.schemes ?? []) as MySchemeRow[]).reduce((s, r) => s + r.paidAheadPaise, 0);
  const s = data.savings;
  const figures: { label: string; paise: number; href: string; tone?: "bad" | "good" }[] = [
    ...(s ? [{ label: t("mine.savings"), paise: s.balancePaise, href: `${base}/my` }] : []),
    ...(share && share.totalPaise > 0 ? [{ label: t("mine.share"), paise: share.sharePaise, href: `${base}/my`, tone: "good" as const }] : []),
    { label: t("mine.paidHapta"), paise: data.totals.totalPaidPaise, href: `${base}/my/hapta` },
    { label: t("mine.upadLeft"), paise: fl?.outstandingPaise ?? 0, href: `${base}/my/upad`, tone: fl?.outstandingPaise > 0 ? "bad" : undefined },
    ...(s?.interestPaise ? [{ label: t("mine.earned"), paise: s.interestPaise, href: `${base}/my` }] : []),
    ...(ahead > 0 ? [{ label: t("mine.ahead"), paise: ahead, href: `${base}/my/hapta` }] : []),
  ];
  const open: { href: string; label: string; icon: ReactNode; tone: Tone }[] = [
    { href: `${base}/my/hapta`, label: t("mine.tHapta"), icon: <CalendarDays />, tone: "indigo" },
    { href: `${base}/my`, label: t("mine.tSavings"), icon: <PiggyBank />, tone: "emerald" },
    { href: `${base}/my/upad`, label: t("mine.tUpad"), icon: <HandCoins />, tone: "orange" },
    { href: `${base}/my/payments`, label: t("mine.tPayments"), icon: <ReceiptText />, tone: "sky" },
    { href: `${base}/my/statement`, label: t("mine.tStatement"), icon: <FileText />, tone: "violet" },
    { href: `${base}/my/year`, label: t("mine.tYear"), icon: <CalendarDays />, tone: "pink" },
    { href: `${base}/tools/upad-calculator`, label: t("mine.tCalc"), icon: <Calculator />, tone: "amber" },
    { href: `${base}/mandal`, label: t("mine.tMandal"), icon: <Building2 />, tone: "indigo" },
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3">
        <h1 className="text-xl font-bold tracking-tight lg:text-[1.7rem]">{t("dash.namaste", { name: data.member.name.split(" ")[0] })}</h1>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <OrgLogo logoUrl={org.logoUrl} className="size-5 rounded-md">
            {null}
          </OrgLogo>
          <span className="min-w-0 truncate">
            {org.name} · {t("mdash.memberNo", { no: data.member.membershipNumber })}
          </span>
        </p>
      </div>
      <PushStatus variant="nudge" className="mb-3" />

      <section aria-label={t("mine.toPay")} className="bg-hero mb-3 rounded-3xl p-5 shadow-lg shadow-indigo-950/20">
        {toPay > 0 ? (
          <>
            <p className="text-sm font-medium text-white/85">{t("mine.toPay")}</p>
            <p className="text-4xl font-extrabold tracking-tight tabular-nums">{money.short(toPay)}</p>
            <ul className="mt-3 divide-y divide-white/15 rounded-2xl bg-white/12 px-3.5 text-sm">
              {dues.map((d) => (
                <li key={d.key}>
                  <Link href={d.href} className="flex min-h-11 items-center gap-2">
                    <span className="flex-1">{d.label}</span>
                    <b className="tabular-nums">{money.short(d.paise)}</b>
                    <ChevronRight className="size-4 text-white/70" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="flex items-center gap-3">
            <CheckCircle2 className="size-9 shrink-0 text-gold" />
            <span>
              <span className="block text-xl leading-tight font-bold">{t("mine.clear")}</span>
              <span className="text-sm text-white/85">{next ? t("mine.next", { amount: money.short(next.amountPaise), date: formatDate(next.dueDate) }) : t("mine.clearSub")}</span>
            </span>
          </p>
        )}
        {live && (
          <div className="mt-4 flex flex-wrap gap-2 [&>*]:h-11 [&>*]:flex-1">
            <PaymentRequestDialog methods={org.settings.paymentMethods} purpose={dues[0] && dues[0].key !== "hapta" ? "upad" : undefined} triggerClassName="h-11 bg-gold font-bold text-gold-foreground shadow-md shadow-black/20 hover:bg-gold/90 md:h-11" />
            {org.settings.fundLoans?.allowMemberRequests && (
              <Link href={`${base}/my/upad?new=1`} className={cn(buttonVariants(), "h-11 bg-white/15 text-white shadow-none hover:bg-white/25 md:h-11")}>
                {t("mdash.requestUpad")}
              </Link>
            )}
          </div>
        )}
      </section>

      {live && (
        <Suspense fallback={null}>
          <VoteWaiting orgId={orgId} className="mb-3" />
          <GuarantorAsked orgId={orgId} className="mb-3" />
        </Suspense>
      )}

      {live && <WhatsNew ids={["payShot", ...(org.settings.fundLoans?.allowMemberRequests ? (["myQueue"] as const) : []), "spend", "family"]} base={base} className="mb-3" />}

      {waiting.length > 0 && (
        <section aria-label={t("mine.waiting")} className="mb-3 rounded-2xl bg-card p-1.5 shadow-card ring-2 ring-amber-400/40">
          <h2 className="px-2 pt-1.5 text-xs font-semibold text-warning-ink">{t("mine.waiting")}</h2>
          {waiting.map((w) => (
            <Link key={w.key} href={w.href} className="flex min-h-12 items-center gap-3 rounded-xl px-2 text-sm active:bg-muted">
              <Clock className="size-5 shrink-0 text-warning-ink" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{w.text}</span>
                <span className="block text-xs text-muted-foreground">{w.sub ?? formatDate(w.date)}</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </section>
      )}
      <NextMeeting orgId={orgId} meeting={data.nextMeeting} />

      <section className="mt-5" aria-label={t("mine.figures")}>
        <SectionTitle>{t("mine.figures")}</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {figures.map((f) => (
            <Link key={f.label} href={f.href} className="rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06] active:bg-muted max-sm:last:odd:col-span-2">
              <span className="flex items-start justify-between gap-1 text-[13px] leading-tight text-muted-foreground">
                {f.label} <ChevronRight className="size-4 shrink-0" />
              </span>
              <span className={cn("mt-1 block text-xl font-bold tabular-nums", TONE_TEXT[f.tone ?? "none"])}>{money.short(f.paise)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-5" aria-label={t("mine.open")}>
        <SectionTitle>{t("mine.open")}</SectionTitle>
        <nav aria-label={t("mine.open")} className="grid grid-cols-4 gap-y-1 rounded-2xl bg-card px-1 py-2 shadow-card ring-1 ring-foreground/[0.06]">
          {open.map((o) => (
            <Link key={o.href} href={o.href} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 py-2 text-center active:bg-muted">
              <IconChip tone={o.tone} size="lg">
                {o.icon}
              </IconChip>
              <span className="line-clamp-2 w-full text-xs leading-tight font-semibold break-words">{o.label}</span>
            </Link>
          ))}
        </nav>
      </section>

      <section className="mt-5">
        <SectionTitle
          action={
            data.receipts.length > 0 ? (
              <Link href={`${base}/my/payments`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-primary")}>
                {t("mine.viewAll")} <ArrowRight />
              </Link>
            ) : undefined
          }
        >
          {t("mdash.recentReceipts")}
        </SectionTitle>
        {data.receipts.length === 0 ? (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground shadow-card ring-1 ring-foreground/[0.06]">{t("mdash.noReceipts")}</p>
        ) : (
          <Rows>
            {data.receipts.slice(0, 3).map((r: any) => (
              <li key={r._id}>
                <Link href={`${base}/receipts/${r._id}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 active:bg-muted">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.lines?.map((l: any) => l.description).join(", ") || r.receiptNumber}</span>
                    <span className="block text-xs text-muted-foreground">{formatDate(r.date)}</span>
                  </span>
                  {r.status === "cancelled" && <StatusBadge status="cancelled" />}
                  <b className="tabular-nums">{money.short(r.amountPaise)}</b>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </Rows>
        )}
      </section>
      <PersonalHisabCard />
    </div>
  );
}
