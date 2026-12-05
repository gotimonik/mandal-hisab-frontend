import Link from "next/link";
import { ArrowDownToLine, BarChart3, CalendarClock, CalendarDays, HandCoins, History, Lock } from "lucide-react";
import { api, qs } from "@/lib/server/api";
import { can, getOrg, getMoney } from "@/lib/server/data";
import type { FundLoanMonth, MonthView } from "@/lib/types";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { ActionButton } from "@/components/app/action-button";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { paiseToRupeeInput } from "@/lib/format";
import { requestMonth } from "@/lib/server/today";
import { MonthList, MonthSwitcher } from "@/features/monthly/month-list";
import { IconChip, ProgressBar } from "@/components/app/bits";
import { ChangeDueDayDialog, ChangeHaptaDialog, HaptaSetupForm } from "@/features/monthly/hapta-setup";
import { LoanPaymentDialog } from "@/features/fund-loans/loan-payment-dialog";
import { getT } from "@/i18n/server";
import { monthName as monthNameL } from "@/i18n/core";
import type { ReminderRow } from "@/lib/reminder-text";

interface RemindSheet {
  month: string;
  haptaDueDay: number | null;
  upadDueDay: number;
  rows: ReminderRow[];
}

export const metadata = { title: "Monthly hapta" };

const addMonths = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
};

export default async function MonthlyPage({ params, searchParams }: PageProps<"/org/[orgId]/monthly">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const thisMonth = await requestMonth();
  const m = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : thisMonth;
  const filter = typeof sp.show === "string" ? sp.show : "";
  const [org, view, loans] = await Promise.all([getOrg(orgId), api<MonthView>(`/orgs/${orgId}/monthly${qs({ month: m })}`), api<FundLoanMonth>(`/orgs/${orgId}/fund-loans/month${qs({ month: m })}`)]);
  // getOrg is already in flight above (and cached), so this resolves without a second wait
  const money = await getMoney(orgId);
  const base = `/org/${orgId}/monthly`;
  const canCollect = can(org, "payments.record") && org.status === "active";
  // each member's WhatsApp reminder: what is due now (earlier months and this month), in sections
  const remindSheet = canCollect ? await api<RemindSheet>(`/orgs/${orgId}/collection-sheet${qs({ month: "current" })}`).catch(() => null) : null;
  const isAdmin = can(org, "org.settings.manage");
  const hapta = org.settings.monthlyHapta;
  const { t, lang } = await getT();
  const monthName = (x: string) => monthNameL(lang, x);

  if (!hapta) {
    return (
      <>
        <PageHeader title={t("monthly.title")} description={t("monthly.desc")} />
        {isAdmin ? (
          <Card className="p-5">
            <h2 className="mb-1 font-medium">{t("monthly.setupTitle")}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{t("monthly.setupDesc", { cur: money.symbol })}</p>
            <HaptaSetupForm inline />
          </Card>
        ) : (
          <EmptyState icon={<CalendarDays />} title={t("monthly.notSetUp")} description={t("monthly.notSetUpDesc")} />
        )}
      </>
    );
  }

  const s = view.summary;
  const pct = s.expectedPaise > 0 ? Math.round((s.collectedPaise / s.expectedPaise) * 100) : 0;
  const toCollect = view.rows.filter((r) => r.outstandingPaise > 0).length;
  return (
    <>
      <PageHeader
        title={t("monthly.title")}
        description={t("monthly.perMember", { amount: money.fmt(hapta.amountPaise), day: hapta.dueDay })}
        actions={
          <>
            {can(org, "reports.view") && (
              <Link href={`${base}/report?month=${m}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <BarChart3 /> {t("monthly.summary")}
              </Link>
            )}
            {canCollect && (
              <Link href={`/org/${orgId}/collect`} className={buttonVariants({ size: "sm" })}>
                <HandCoins /> {t("cday.title")}
              </Link>
            )}
            {can(org, "members.view") && (
              <Link href={`/org/${orgId}/members/collect${m > thisMonth ? `?month=${m}` : ""}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <CalendarClock /> {t("collectSheet.button")}
              </Link>
            )}
            {can(org, "payments.view") && (
              <Link href={`/org/${orgId}/month-close`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Lock /> {t("mclose.button")}
              </Link>
            )}
            {isAdmin && <ChangeHaptaDialog currentRupees={paiseToRupeeInput(hapta.amountPaise)} nextMonth={addMonths(thisMonth, 1)} />}
            {isAdmin && <ChangeDueDayDialog dueDay={hapta.dueDay} thisMonth={thisMonth} startMonth={new Date(hapta.startDate).toISOString().slice(0, 7)} />}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,22rem)_1fr] lg:items-stretch">
        <MonthSwitcher month={m} label={monthName(m)} base={base} prev={addMonths(m, -1)} next={addMonths(m, 1)} />
        <section aria-label={`${monthName(m)} collection`} className="bg-hero relative overflow-hidden rounded-3xl p-4 shadow-lg shadow-primary/20 sm:p-5 lg:row-span-2">
          <div className="pointer-events-none absolute -top-12 -right-8 size-36 rounded-full bg-white/10" />
          <div className="relative flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-white/80">{t("monthly.collectedIn", { month: monthName(m) })}</p>
              <p className="text-3xl font-extrabold tracking-tight tabular-nums">
                <Money paise={s.collectedPaise} short />
              </p>
              <p className="text-xs text-white/80">
                {t("monthly.expectedMembers", { amount: money.short(s.expectedPaise), n: s.members })}
              </p>
            </div>
            <span className="rounded-2xl bg-white/15 px-3 py-1.5 text-lg font-bold tabular-nums">{pct}%</span>
          </div>
          <ProgressBar value={pct} className="relative mt-3 h-2.5 bg-white/20" barClassName="bg-gradient-to-r from-amber-300 to-yellow-200" label={t("monthly.collectedThisMonth")} />
          <div className="relative mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-white/12 px-2 py-2">
              <p className="text-lg leading-tight font-bold tabular-nums">{s.paid}</p>
              <p className="text-[11px] text-white/80">{t("monthly.paid")}</p>
            </div>
            <div className="rounded-2xl bg-white/12 px-2 py-2">
              <p className="text-lg leading-tight font-bold tabular-nums">{toCollect}</p>
              <p className="text-[11px] text-white/80">{t("monthly.toCollect")}</p>
            </div>
            <div className="rounded-2xl bg-white/12 px-2 py-2">
              <p className="text-lg leading-tight font-bold tabular-nums">
                <Money paise={s.outstandingPaise} short />
              </p>
              <p className="text-[11px] text-white/80">{t("monthly.stillDue")}</p>
            </div>
          </div>
        </section>
        <div className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 text-sm shadow-card ring-1 ring-foreground/[0.06]">
          <IconChip tone="emerald" size="sm">
            <ArrowDownToLine />
          </IconChip>
          <span className="min-w-0 flex-1 text-muted-foreground">{t("monthly.cashIn", { month: monthName(m) })}</span>
          <Money paise={s.cashReceivedInMonthPaise} className="font-bold text-foreground" />
        </div>
      </div>

      {(s.earlierHaptaPaise ?? 0) + (s.earlierInterestPaise ?? 0) > 0 && (
        <section aria-label={t("monthly.earlierTitle")} className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-rose-500/8 px-4 py-3 ring-1 ring-rose-500/20">
          <IconChip tone="rose" size="sm">
            <History />
          </IconChip>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
              {t("monthly.earlierTitle")} · <Money paise={(s.earlierHaptaPaise ?? 0) + (s.earlierInterestPaise ?? 0)} />
            </p>
            <p className="text-xs text-rose-700/90 dark:text-rose-300/90">{t("monthly.earlierDesc", { h: money.fmt(s.earlierHaptaPaise ?? 0), i: money.fmt(s.earlierInterestPaise ?? 0), n: s.earlierMembers ?? 0 })}</p>
          </div>
          <Link href={`${base}?month=${m}&show=earlier`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("monthly.earlierShow")}
          </Link>
        </section>
      )}

      <MonthList key={filter} orgId={orgId} rows={view.rows} period={monthName(m)} canCollect={canCollect} initialFilter={filter} collectAll={m <= thisMonth} mandalName={org.name}
        reminders={remindSheet ? { month: remindSheet.month, haptaDueDay: remindSheet.haptaDueDay, upadDueDay: remindSheet.upadDueDay, rows: remindSheet.rows } : undefined}
      />

      {loans.rows.length > 0 && (
        <section className="mt-8" aria-label={t("ax.upadInterest")}>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">{t("monthly.upadInterest", { month: monthName(m) })}</h2>
              <p className="text-sm text-muted-foreground">
                {t("monthly.upadInterestDesc", { a: money.fmt(loans.summary.interestThisMonthPaise), b: money.fmt(loans.summary.collectedThisMonthPaise), c: money.fmt(loans.summary.totalDuePaise) })}
              </p>
            </div>
            <Link href={`/org/${orgId}/fund-loans`} className="text-sm font-medium text-primary hover:underline">
              {t("monthly.allUpad")}
            </Link>
          </div>
          <Card className="divide-y p-0">
            {loans.rows.map((r) => (
              <div key={r.loanId} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 md:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
                <div className="min-w-0">
                  <Link href={`/org/${orgId}/fund-loans/${r.loanId}`} className="truncate font-medium hover:underline">
                    {r.member?.name ?? "—"}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {r.number} · <Money paise={r.outstandingPaise} /> @ {r.monthlyRate}%
                  </div>
                  {r.installment && r.installment.duePaise > 0 && <div className="text-xs font-medium text-warning-ink">{t("upad.installmentDueNow", { amount: money.fmt(r.installment.duePaise) })}</div>}
                </div>
                <div className="col-span-2 row-start-2 text-sm md:col-span-1 md:row-start-auto">
                  <span className="text-xs text-muted-foreground md:hidden">{t("monthly.thisMonthLbl")}</span>
                  {r.thisMonth ? <Money paise={r.thisMonth.interestPaise} /> : "—"}
                  {r.thisMonth && r.thisMonth.paidPaise > 0 && r.thisMonth.paidPaise < r.thisMonth.interestPaise && <span className="text-xs text-muted-foreground">{t("monthly.paidPart", { amount: money.fmt(r.thisMonth.paidPaise) })}</span>}
                </div>
                <div className="col-span-2 row-start-3 text-sm md:col-span-1 md:row-start-auto">
                  {r.carriedForwardPaise > 0 ? (
                    <span className="text-warning-ink">
                      {t("monthly.unpaidEarlier", { amount: money.fmt(r.carriedForwardPaise), n: r.carriedForwardMonths.length })}
                    </span>
                  ) : (
                    <span className="hidden text-muted-foreground md:inline">{t("monthly.noEarlier")}</span>
                  )}
                </div>
                <div className="col-span-2 row-start-4 flex items-center gap-2 md:col-span-1 md:row-start-auto">
                  <StatusBadge status={r.status} />
                  {r.totalDuePaise > 0 && <Money paise={r.totalDuePaise} className="text-sm font-medium" />}
                </div>
                <div className="col-start-2 row-start-1 flex justify-end md:col-start-auto md:row-start-auto md:w-24">
                  {canCollect && (r.totalDuePaise > 0 || (r.installment?.duePaise ?? 0) > 0) && <LoanPaymentDialog methods={org.settings.paymentMethods} loanId={r.loanId} number={r.number} memberName={r.member?.name ?? "member"} interestDuePaise={r.totalDuePaise} outstandingPaise={r.outstandingPaise} installmentDuePaise={r.installment?.duePaise ?? 0} size="xs" label={t("monthly.receive")} />}
                </div>
              </div>
            ))}
          </Card>
        </section>
      )}

      {view.notEnrolled.length > 0 && can(org, "members.manage") && (
        <Card className="mt-4 gap-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-medium">{t("monthly.notEnrolled", { month: monthName(m) })}</h2>
              <p className="text-sm text-muted-foreground">{t("monthly.notEnrolledDesc")}</p>
            </div>
            {org.status === "active" && (
              <ActionButton path={`/orgs/${orgId}/monthly/enroll`} body={{ memberIds: view.notEnrolled.map((x) => x._id), startMonth: m }} successMessage={t("monthly.membersAdded")} confirm={{ title: t("monthly.addConfirm", { n: view.notEnrolled.length, month: monthName(m) }), confirmLabel: t("monthly.add") }}>
                {t("monthly.addAllFrom", { month: monthName(m) })}
              </ActionButton>
            )}
          </div>
          <p className="text-sm">{view.notEnrolled.map((x) => x.name).join(", ")}</p>
        </Card>
      )}
    </>
  );
}
