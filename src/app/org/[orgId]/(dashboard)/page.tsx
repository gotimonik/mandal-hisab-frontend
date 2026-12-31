import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  DatabaseBackup,
  HandCoins,
  History,
  Landmark,
  Lock,
  Percent,
  PiggyBank,
  Receipt,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/server/api";
import { getMe, getOrg, can, getMoney } from "@/lib/server/data";
import { buildQuickActions } from "@/lib/nav";
import { StatCard } from "@/components/app/stat-card";
import { Money } from "@/components/app/money";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { ActionRow, CountPill, IconChip, ProgressBar, SectionTitle } from "@/components/app/bits";
import { QuickGrid } from "@/components/app/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, label, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";
import { MonthlyChart } from "@/features/dashboard/monthly-chart";
import { monthsBetween } from "@/lib/months";
import { MemberDashboard } from "@/features/dashboard/member-dashboard";
import { RoutineCard } from "@/features/monthly/routine";
import { SchemesOverview } from "@/features/dashboard/schemes-overview";
import { SetupChecklist, type SetupStep } from "@/features/dashboard/setup-checklist";
import { FullHisab } from "@/features/dashboard/full-hisab";
import { DemoVideo } from "@/components/app/demo-video";
import { site } from "@/config/site";
import { getT } from "@/i18n/server";
import { intlLocale, monthName, type Lang, type T } from "@/i18n/core";
import type { MoneyFmt } from "@/lib/currency";
import { OrgLogo } from "@/components/app/org-logo";
import { GuarantorAsked } from "@/features/guarantor/my-guarantees";
import { VoteWaiting } from "@/features/votes/vote-waiting";
import { NextMeeting } from "@/features/meetings/next-meeting";
import { PersonalHisabCard } from "@/features/personal/personal-card";
import { PushStatus } from "@/components/app/push-status";
import { WhatsNew } from "@/components/app/whats-new";
import { ExportCsvButton } from "@/components/app/export-csv-button";

export const metadata = { title: "Dashboard" };

const monthLabel = (lang: Lang, iso: string) => new Intl.DateTimeFormat(intlLocale(lang), { month: "long", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function DashboardPage({ params }: PageProps<"/org/[orgId]">) {
  const { orgId } = await params;
  const [org, d, me] = await Promise.all([getOrg(orgId), api<any>(`/orgs/${orgId}/dashboard`), getMe()]);
  // getOrg is already in flight above (and cached), so this resolves without a second wait
  const money = await getMoney(orgId);
  if (d.role === "member") return <MemberDashboard orgId={orgId} data={d} org={org} />;
  const t = d.totals;
  const { t: tr, lang } = await getT();
  const base = `/org/${orgId}`;
  const isAdmin = d.role === "admin";
  // In member-savings Mandals hapta is not income, so the income/expense views would mislead.
  const incomeBooks = org.settings.haptaTreatment === "income";
  const quick = buildQuickActions(orgId, org.myPermissions, org.myRole, { live: org.status === "active" }, tr);
  // Insights: plain facts worked out from the hisab (no guesses)
  const insights: { key: string; icon: ReactNode; text: string }[] = [];
  if ((t.upadMonthlyInterestPaise ?? 0) > 0) insights.push({ key: "upadInterest", icon: <TrendingUp />, text: tr("dash.insUpad", { amount: money.fmt(t.upadMonthlyInterestPaise) }) });
  // each hapta share: the same figure as the members sheet and each member's own page
  if ((t.eachSharePaise ?? 0) > 0) insights.push({ key: "share", icon: <PiggyBank />, text: tr(t.sharesByHapta === false ? "dash.insShareAllMember" : "dash.insShareAll", { total: money.fmt(t.shareOutTotalPaise), per: money.fmt(t.eachSharePaise) }) });
  else if (t.eachSharePaise === undefined && (t.perShareMandalPaise ?? 0) > 0) insights.push({ key: "share", icon: <PiggyBank />, text: tr("dash.insShare", { own: money.fmt(t.mandalOwnPaise), per: money.fmt(t.perShareMandalPaise) }) });
  if ((t.mandalCashPaise ?? 0) > 0 && can(org, "withdrawals.record")) insights.push({ key: "cash", icon: <Banknote />, text: tr("dash.insCash", { amount: money.fmt(t.mandalCashPaise) }) });

  const expected = t.monthExpectedPaise ?? 0;
  const collected = t.monthCollectedAgainstDuePaise ?? 0;
  const monthDue = t.monthPendingPaise ?? 0;
  const pct = expected > 0 ? Math.round((collected / expected) * 100) : 0;
  /** everything that can be collected today: hapta due so far and upad interest */
  const toCollect = (t.outstandingHaptaPaise ?? 0) + (t.fundLoanInterestDuePaise ?? 0);
  const olderDue = Math.max(0, (t.outstandingHaptaPaise ?? 0) - monthDue);
  const month = monthLabel(lang, d.asOf);
  const monthsLeft = org.settings.endMonth ? monthsBetween(String(d.asOf).slice(0, 7), org.settings.endMonth) : 0;
  // Backup reminder (admins): none yet, over a month old, or this month is all collected and money
  // has moved since the last one — the moment a backup is most worth having.
  const backup = can(org, "org.settings.manage") && !org.platformView
    ? await api<{ due: boolean; daysSince: number | null; changedSinceBackup: boolean }>(`/orgs/${orgId}/backup/status`).catch(() => null)
    : null;
  const allCollected = expected > 0 && collected >= expected;
  const backupTitle = !backup
    ? null
    : backup.daysSince === null
      ? tr("dash.backupFirst")
      : backup.due
        ? tr("dash.backupOld", { days: backup.daysSince })
        : allCollected && backup.changedSinceBackup
          ? tr("dash.backupCollected", { month })
          : null;

  // New-Mandal checklist (admins). `setup` is missing from older API versions — then nothing changes.
  const setup: { otherMembers: number; otherLogins: number; hasMoney: boolean } | undefined = d.setup;
  const setupSteps: SetupStep[] | null =
    isAdmin && setup && org.status === "active" && !org.platformView && !org.settings.settlement
      ? [
          { key: "created", done: true, title: tr("dash.setupCreated"), subtitle: tr("dash.setupCreatedSub") },
          { key: "members", done: setup.otherMembers > 0, title: tr("dash.setupMembers"), subtitle: tr("dash.setupMembersSub"), href: `${base}/members?new=1` },
          { key: "hapta", done: (t.activeSchemes ?? 0) > 0, title: tr("dash.setupHapta"), subtitle: tr("dash.setupHaptaSub"), href: `${base}/schemes` },
          {
            key: "money",
            done: setup.hasMoney,
            title: tr("dash.setupMoney"),
            subtitle: tr("dash.setupMoneySub"),
            href: `${base}/monthly`,
            extra: org.settings.openingImport ? undefined : { label: tr("dash.setupImport"), href: `${base}/settings/import` },
          },
          { key: "invite", done: setup.otherLogins > 0, optional: true, title: tr("dash.setupInvite"), subtitle: tr("dash.setupInviteSub"), href: `${base}/users` },
        ]
      : null;
  // While required steps are open the checklist carries the import link, and ₹0 cards would only add noise.
  const setupOpen = !!setupSteps && setupSteps.some((s) => !s.optional && !s.done);
  const noMoneyYet = setup ? !setup.hasMoney : false;

  type Todo = { key: string; href: string; tone: Tone; icon: React.ReactNode; title: string; subtitle?: string; trailing: React.ReactNode };
  const todos: Todo[] = [];
  const pend = d.pending;
  if ((pend.upadRequests ?? 0) > 0 && can(org, "withdrawals.record")) todos.push({ key: "ur", href: `${base}/fund-loans`, tone: "orange", icon: <HandCoins />, title: tr("dash.upadRequests"), subtitle: tr("dash.upadRequestsSub"), trailing: <CountPill n={pend.upadRequests} tone="orange" /> });
  if ((pend.upadPayments ?? 0) > 0 && can(org, "payments.verify")) todos.push({ key: "up", href: `${base}/fund-loans`, tone: "orange", icon: <ClipboardCheck />, title: tr("dash.upadPayments"), subtitle: tr("dash.upadPaymentsSub"), trailing: <CountPill n={pend.upadPayments} tone="orange" /> });
  if (pend.payments > 0) todos.push({ key: "p", href: `${base}/collections?status=pending`, tone: "indigo", icon: <ClipboardCheck />, title: tr("dash.paymentsToVerify"), subtitle: tr("dash.paymentsToVerifySub"), trailing: <CountPill n={pend.payments} tone="indigo" /> });
  if ((pend.unlinked ?? 0) > 0 && can(org, "memberships.manage")) todos.push({ key: "ul", href: `${base}/users`, tone: "sky", icon: <UserPlus />, title: tr("dash.unlinked"), subtitle: tr("dash.unlinkedSub"), trailing: <CountPill n={pend.unlinked} tone="sky" /> });
  if (pend.memberships > 0 && can(org, "memberships.manage")) todos.push({ key: "m", href: `${base}/users`, tone: "sky", icon: <UserPlus />, title: tr("dash.joinRequests"), subtitle: tr("dash.joinRequestsSub"), trailing: <CountPill n={pend.memberships} tone="sky" /> });
  if (pend.expenses > 0) todos.push({ key: "e", href: `${base}/expenses?status=pending`, tone: "pink", icon: <Receipt />, title: tr("dash.expensesToApprove"), trailing: <CountPill n={pend.expenses} tone="pink" /> });
  if (pend.loans > 0) todos.push({ key: "l", href: `${base}/loans?status=applied`, tone: "violet", icon: <Landmark />, title: tr("dash.loanApplications"), trailing: <CountPill n={pend.loans} tone="violet" /> });
  if ((t.fundLoanInterestDuePaise ?? 0) > 0) todos.push({ key: "ui", href: `${base}/fund-loans`, tone: "amber", icon: <Banknote />, title: tr("dash.upadInterest"), subtitle: tr("dash.activeUpad", { n: t.activeFundLoans ?? 0 }), trailing: <Money paise={t.fundLoanInterestDuePaise} className="text-sm font-bold text-warning-ink" /> });
  if (olderDue > 0) todos.push({ key: "od", href: `${base}/installments?status=overdue`, tone: "rose", icon: <AlertTriangle />, title: tr("dash.olderHapta"), subtitle: tr("dash.earlierMonths"), trailing: <Money paise={olderDue} className="text-sm font-bold text-destructive" /> });

  /** each figure with the line that explains it */
  const glanceCards = (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
          <StatCard label={tr("dash.cashOnHand")} value={money.compact(t.mandalCashPaise ?? 0)} icon={<Banknote />} accent="emerald" hint={tr("dash.cashOnHandHint")} href={can(org, "accounts.view") ? `${base}/cashbook` : undefined} />
          <StatCard label={tr("dash.upadOut")} value={money.compact(t.fundLoansOutstandingPaise ?? 0)} icon={<HandCoins />} accent="orange" hint={tr("dash.activeUpad", { n: t.activeFundLoans ?? 0 })} href={`${base}/fund-loans`} />
          <StatCard label={tr("dash.unpaidInterest")} value={money.compact(t.fundLoanInterestDuePaise ?? 0)} icon={<Percent />} tone={(t.fundLoanInterestDuePaise ?? 0) > 0 ? "warn" : "good"} hint={tr("dash.unpaidInterestHint", { n: t.activeFundLoans ?? 0 })} href={`${base}/fund-loans`} />
          <StatCard label={tr("dash.mandalFund")} value={money.compact(t.mandalFundPaise ?? t.mandalCashPaise ?? 0)} icon={<Wallet />} accent="emerald" hint={tr("dash.mandalFundHint", { cash: money.fmt(t.mandalCashPaise ?? 0), upad: money.fmt(t.fundLoansOutstandingPaise ?? 0) })} href={can(org, "accounts.view") ? `${base}/cashbook` : undefined} />
          <StatCard label={tr("dash.memberBalances")} value={money.compact(t.totalMemberBalancesPaise ?? 0)} icon={<PiggyBank />} accent="violet" hint={<BalanceParts parts={t.memberBalanceParts} tr={tr} money={money} />} />
          <StatCard label={tr("dash.membersCard")} value={t.activeMembers} icon={<Users />} accent="sky" hint={t.totalMembers !== undefined && t.totalMembers !== t.activeMembers ? tr("dash.inTotal", { n: t.totalMembers }) : tr("dash.activeLower")} href={`${base}/members`} />
          <StatCard label={tr("dash.yearHapta")} value={`${d.collectionPerformance.percent}%`} icon={<TrendingUp />} accent="indigo" hint={tr("dash.ofDue", { a: money.fmt(d.collectionPerformance.collectedPaise), b: money.fmt(d.collectionPerformance.duePaise) })} />
          <StatCard label={tr("dash.interestCredited")} value={money.compact(t.interestThisMonthPaise ?? 0)} icon={<Percent />} accent="pink" hint={t.interestThisFyPaise !== undefined ? tr("dash.thisMonthFy", { amount: money.fmt(t.interestThisFyPaise) }) : tr("dash.thisMonth")} />
          <StatCard label={tr("dash.cashReceived")} value={money.compact(t.monthHaptaCashPaise ?? 0)} icon={<ArrowDownToLine />} accent="emerald" hint={tr("dash.haptaAnyMonth")} />
          <StatCard label={tr("dash.pendingHapta")} value={money.compact(t.outstandingHaptaPaise ?? 0)} icon={<CalendarClock />} tone={(t.outstandingHaptaPaise ?? 0) > 0 ? "warn" : "good"} hint={tr("dash.allMonths")} href={`${base}/monthly?show=due`} />
        </div>
  );

  const details = (
    <>
      {/* ---- insights: worked out from the hisab */}
      {insights.length > 0 && (
        <section aria-label={tr("dash.insights")} className="mt-4 rounded-2xl bg-card p-4 shadow-card ring-1 ring-border sm:p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-[10px] bg-gold/25 text-[#8a6a10]">
              <Sparkles className="size-4" />
            </span>
            <h2 className="flex-1 font-bold">{tr("dash.insights")}</h2>
            {can(org, "members.view") && (
              <Link href={`/org/${orgId}/members/insights`} className="text-sm font-semibold text-primary hover:underline">
                {tr("insights.title")} →
              </Link>
            )}
          </div>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {insights.map((x) => (
              <li key={x.key} className="flex items-start gap-2.5 rounded-xl bg-muted/70 p-3 text-sm leading-snug">
                <span className="mt-0.5 shrink-0 text-primary [&_svg]:size-4">{x.icon}</span>
                <span>{x.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SchemesOverview schemes={d.schemes} orgId={orgId} money={money} />

      {!noMoneyYet && (
      <section className="mt-5" aria-label={tr("ax.fund")}>
        {/* on a computer these cards are at the top */}
        <SectionTitle className="lg:hidden">{tr("dash.glance")}</SectionTitle>
        <div className="lg:hidden">{glanceCards}</div>
        <MemberShare
          cashPaise={t.mandalCashPaise ?? 0}
          upadPaise={t.fundLoansOutstandingPaise ?? 0}
          pendingHaptaPaise={t.outstandingHaptaPaise ?? 0}
          upadInterestPaise={t.fundLoanInterestDuePaise ?? 0}
          members={t.activeMembers ?? 0}
          shares={t.activeShares ?? t.activeMembers ?? 0}
          tr={tr}
          money={money}
        />
        {isAdmin && (t.activeLoans > 0 || incomeBooks) && (
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {t.fyIncomePaise !== undefined && <StatCard label={tr("dash.incomeFy", { fy: d.financialYear })} value={money.compact(t.fyIncomePaise)} icon={<Banknote />} accent="emerald" />}
            {t.fyExpensesPaise !== undefined && <StatCard label={tr("dash.expensesFy", { fy: d.financialYear })} value={money.compact(t.fyExpensesPaise)} icon={<Receipt />} accent="pink" />}
            <StatCard label={tr("dash.activeLoans")} value={t.activeLoans} icon={<Landmark />} accent="violet" hint={tr("dash.principalOut", { amount: money.fmt(t.loanOutstandingPrincipalPaise) })} />
            <StatCard label={tr("dash.overdueCard")} value={money.compact(t.overdueAmountPaise)} icon={<AlertTriangle />} hint={tr("dash.installmentsN", { n: t.overdueInstallments })} tone={t.overdueInstallments > 0 ? "bad" : "good"} />
          </div>
        )}
      </section>
      )}

      {d.monthlyChart && incomeBooks && (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle className="font-bold">{tr("dash.incomeVsExpenses")}</CardTitle>
          </CardHeader>
          <CardContent>
            <MonthlyChart data={d.monthlyChart} />
          </CardContent>
        </Card>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-bold">{tr("dash.upcoming")}</CardTitle>
            <CardAction>
              <Link href={`${base}/installments?status=upcoming`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-primary")}>
                {tr("common.all")} <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {d.upcomingDues.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tr("dash.nothingUpcoming")}</p>
            ) : (
              <ul className="divide-y text-sm">
                {d.upcomingDues.map((u: any) => (
                  <li key={u._id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{u.memberName}</span>
                      <span className="text-xs text-muted-foreground">
                        {tr("dash.dueOn", { period: u.periodLabel, date: formatDate(u.dueDate) })}
                      </span>
                    </span>
                    <Money paise={u.amountPaise - u.paidPaise} className="font-semibold" />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="font-bold">{tr("dash.activity")}</CardTitle>
            {can(org, "transactions.view") && (
              <CardAction>
                <Link href={`${base}/transactions`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-primary")}>
                  {tr("dash.ledger")} <ArrowRight />
                </Link>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {d.recentTransactions.length === 0 ? (
              <EmptyState title={tr("dash.noTx")} description={tr("dash.noTxDesc")} />
            ) : (
              <ul className="divide-y text-sm">
                {d.recentTransactions.map((tx: any) => {
                  const kind = txKind(tx.type);
                  return (
                    <li key={tx._id} className="flex items-center gap-3 py-2.5">
                      <IconChip tone={kind.tone} size="sm">
                        {kind.icon}
                      </IconChip>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{tx.description}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(tx.date)} · {label({}, tx.type)} {tx.reversedBy && <StatusBadge status="reversed" className="ml-1" />}
                        </span>
                      </span>
                      <Money paise={tx.amountPaise} className="font-semibold" />
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {d.recentWithdrawals?.length > 0 && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="font-bold">{tr("dash.recentWithdrawals")}</CardTitle>
            <CardAction>
              <Link href={`${base}/withdrawals`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-primary")}>
                {tr("common.all")} <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {d.recentWithdrawals.map((w: any) => (
                <li key={w._id}>
                  <Link href={`${base}/withdrawals/${w._id}`} className="flex items-center gap-3 py-2.5">
                    <IconChip tone="rose" size="sm">
                      <ArrowUpFromLine />
                    </IconChip>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{w.memberName}</span>
                      <span className="text-xs text-muted-foreground">
                        {w.number} · {formatDate(w.date)}
                      </span>
                    </span>
                    <Money paise={w.amountPaise} className="font-semibold" />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {d.accounts?.length > 0 && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="font-bold">{tr("dash.accountBalances")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {d.accounts.map((a: any) => (
              <div key={a._id} className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/8 px-3 py-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <Wallet className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                  <span className="truncate">{a.name}</span>
                </span>
                <Money paise={a.balancePaise} className="font-bold" />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );

  return (
    <>
      <div className="mb-3 lg:mb-4">
        {/* phones: the bar above already names the Mandal */}
        <p className="hidden items-center gap-2 text-sm font-medium text-muted-foreground lg:flex">
          <OrgLogo logoUrl={org.logoUrl} className="size-6 rounded-md">
            {null}
          </OrgLogo>
          <span className="min-w-0 truncate">
            {org.name} · {tr("dash.fy", { fy: d.financialYear })}
          </span>
        </p>
        <h1 className="text-xl font-bold tracking-tight lg:text-[1.7rem]">{tr("dash.namaste", { name: me.user.name.split(" ")[0] })}</h1>
        {org.settings.endMonth && !org.settings.settlement && (
          <p className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-700 dark:text-violet-300">
            {tr("dash.runsUntil", { month: monthName(lang, org.settings.endMonth) })} · {monthsLeft > 0 ? (monthsLeft === 1 ? tr("dash.oneMonthLeft") : tr("dash.monthsLeft", { n: monthsLeft })) : tr("dash.ended")}
          </p>
        )}
      </div>
      {isAdmin && (org.settings.settlement || (org.settings.endMonth && monthsLeft <= 1)) && org.status === "active" && (
        <Link href={`${base}/settings/close`} className="mb-4 flex items-center gap-3 rounded-2xl bg-amber-500/12 p-3.5 text-sm ring-1 ring-amber-500/30">
          <Lock className="size-5 shrink-0 text-amber-700 dark:text-amber-300" />
          <span className="min-w-0 flex-1">
            <b>{org.settings.settlement ? tr("dash.closingProgress") : monthsLeft > 0 ? tr("dash.endsThisMonth") : tr("dash.endPassed")}</b>
            <span className="block text-xs text-muted-foreground">{org.settings.settlement ? tr("dash.paidOutSoFar", { n: org.settings.settlement.payouts.length }) : tr("dash.settleWhenReady")}</span>
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      {setupSteps && (
        <SetupChecklist
          orgId={orgId}
          steps={setupSteps}
          labels={{ title: tr("dash.setupTitle"), sub: tr("dash.setupSub"), hide: tr("dash.setupHide"), optional: tr("dash.setupOptional") }}
          video={
            site.demoVideo && (
              <DemoVideo
                variant="inline"
                src={site.demoVideo.src}
                poster={site.demoVideo.poster}
                source="setup_checklist"
                labels={{ title: tr("demo.title"), desc: tr("demo.desc", { min: site.demoVideo.minutes }), watch: tr("demo.title"), lang: tr("demo.lang") }}
              />
            )
          }
        />
      )}
      {/* a Mandal created as "already running": its setup comes first (also while it waits for approval) */}
      {isAdmin && org.settings.runningSetup && !org.settings.openingImport && (org.status === "active" || org.status === "pending") ? (
        <Link href={`${base}/settings/import`} className="mb-4 flex items-center gap-3 rounded-2xl bg-emerald-500/10 p-4 text-sm ring-2 ring-emerald-500/30">
          <History className="size-6 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <span className="min-w-0 flex-1">
            <b className="text-[0.9375rem]">{tr("dash.runningTitle")}</b>
            <span className="block text-xs text-muted-foreground">{tr("dash.runningSub")}</span>
          </span>
          <span className={buttonVariants({ size: "sm" })}>
            {tr("dash.runningGo")} <ArrowRight />
          </span>
        </Link>
      ) : (
        isAdmin && !setupOpen && org.status === "active" && !org.settings.openingImport && (t.mandalCashPaise ?? 0) === 0 && (t.totalMemberBalancesPaise ?? 0) === 0 && (t.fundLoansOutstandingPaise ?? 0) === 0 && (
          <Link href={`${base}/settings/import`} className="mb-4 flex items-center gap-3 rounded-2xl bg-sky-500/10 p-3.5 text-sm ring-1 ring-sky-500/25">
            <History className="size-5 shrink-0 text-sky-700 dark:text-sky-300" />
            <span className="min-w-0 flex-1">
              <b>{tr("dash.importTitle")}</b>
              <span className="block text-xs text-muted-foreground">{tr("dash.importSub")}</span>
            </span>
            <ArrowRight className="size-4" />
          </Link>
        )
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
        {/* ---- this month's hapta: the hero */}
        <section aria-label={tr("ax.thisMonth")} className="bg-hero relative overflow-hidden rounded-3xl p-5 shadow-lg shadow-indigo-950/20 sm:p-6">
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-white/80">{tr("dash.haptaCollected", { month })}</p>
              <p className="font-display mt-1 text-4xl font-extrabold tracking-tight tabular-nums">{money.compact(collected)}</p>
              <p className="mt-0.5 text-sm text-white/80">{tr("dash.ofExpected", { amount: money.short(expected) })}</p>
            </div>
            <span className="rounded-2xl bg-white/15 px-3 py-1.5 text-lg font-bold tabular-nums backdrop-blur">{pct}%</span>
          </div>
          <ProgressBar value={pct} className="relative mt-4 h-3 bg-white/20" barClassName="bg-gradient-to-r from-amber-300 to-yellow-200" label={`${month} collection`} />
          <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-white/90">
              {monthDue > 0 ? (
                <span className="font-bold">{tr("dash.stillToCollect", { amount: money.short(monthDue) })}</span>
              ) : toCollect > 0 ? (
                // this month's hapta is in, but older hapta or upad interest is still owed
                <span className="font-bold">{tr("go.toCollect", { amount: money.short(toCollect) })}</span>
              ) : expected > 0 ? (
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="size-4" /> {tr("dash.everyonePaid")}
                </span>
              ) : (
                tr("dash.noHaptaThisMonth")
              )}
            </p>
            {can(org, "payments.record") && (
              <Link href={toCollect > 0 && org.status === "active" ? `${base}/collect` : `${base}/monthly`} className={cn(buttonVariants({ size: "lg" }), "h-11 bg-gold font-bold text-gold-foreground shadow-md shadow-black/20 hover:bg-gold/90 md:h-11")}>
                <HandCoins /> {tr("dash.collectHapta")}
              </Link>
            )}
          </div>
        </section>

        {/* ---- needs attention (phones: only when something does) */}
        <Card className={cn("gap-2 py-3", todos.length === 0 && "max-lg:hidden")}>
          <CardHeader className="px-4">
            <CardTitle className="text-base font-bold">{tr("dash.needsAttention")}</CardTitle>
          </CardHeader>
          <CardContent className="px-2">
            {todos.length === 0 ? (
              <div className="flex items-center gap-3 px-2 py-3">
                <IconChip tone="emerald">
                  <CheckCircle2 />
                </IconChip>
                <div>
                  <p className="text-sm font-semibold">{tr("dash.allCaughtUp")}</p>
                  <p className="text-xs text-muted-foreground">{tr("dash.nothingWaiting")}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col">
                {todos.map(({ key, ...row }) => (
                  <ActionRow key={key} {...row} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {org.status === "active" && !org.platformView && (
        <Suspense fallback={null}>
          <VoteWaiting orgId={orgId} className="mt-4" />
          <GuarantorAsked orgId={orgId} className="mt-4" />
        </Suspense>
      )}

      {org.status === "active" && !noMoneyYet && !setupOpen && !org.platformView && can(org, "payments.record") && (
        <WhatsNew ids={[...(isAdmin ? (["voting", "guarantor"] as const) : []), "meeting", "byShot", ...(org.settings.settlement ? [] : (["routine"] as const)), ...(can(org, "withdrawals.record") ? (["queue"] as const) : []), "spend", "family"]} base={base} className="mt-4" />
      )}

      {/* ---- the month's routine: how far it is and what comes next */}
      {org.status === "active" && !noMoneyYet && !org.settings.settlement && can(org, "payments.record") && (
        <Suspense fallback={null}>
          <RoutineCard orgId={orgId} money={money} />
        </Suspense>
      )}

      {/* ---- the Mandal's figures first, then the tools. Phones: small tiles, so both are near the top
              (the full cards, with what each is made of, are in "See full hisab") */}
      {!noMoneyYet && (
        <section className="mt-4" aria-label={tr("dash.glance")}>
          <SectionTitle>{tr("dash.glance")}</SectionTitle>
          <div className="grid grid-cols-2 gap-2 lg:hidden">
            <KeyFigure href={can(org, "accounts.view") ? `${base}/cashbook` : undefined} tone="emerald" icon={<Banknote />} label={tr("dash.cashOnHand")} value={money.compact(t.mandalCashPaise ?? 0)} />
            <KeyFigure href={`${base}/fund-loans`} tone="orange" icon={<HandCoins />} label={tr("dash.upadOut")} value={money.compact(t.fundLoansOutstandingPaise ?? 0)} />
            <KeyFigure href={`${base}/monthly?show=due`} tone="amber" icon={<CalendarClock />} label={tr("dash.pendingHapta")} value={money.compact(t.outstandingHaptaPaise ?? 0)} warn={(t.outstandingHaptaPaise ?? 0) > 0} />
            <KeyFigure href={`${base}/fund-loans?status=due`} tone="amber" icon={<Percent />} label={tr("dash.unpaidInterest")} value={money.compact(t.fundLoanInterestDuePaise ?? 0)} warn={(t.fundLoanInterestDuePaise ?? 0) > 0} />
            <KeyFigure href={`${base}/members/sheet`} tone="violet" icon={<PiggyBank />} label={tr("dash.memberBalances")} value={money.compact(t.totalMemberBalancesPaise ?? 0)} />
            <KeyFigure href={can(org, "accounts.view") ? `${base}/cashbook` : undefined} tone="emerald" icon={<Wallet />} label={tr("dash.mandalFund")} value={money.compact(t.mandalFundPaise ?? t.mandalCashPaise ?? 0)} />
            <KeyFigure href={`${base}/members`} tone="sky" icon={<Users />} label={tr("dash.membersCard")} value={t.activeMembers} />
            <KeyFigure tone="indigo" icon={<TrendingUp />} label={tr("dash.yearHapta")} value={`${d.collectionPerformance.percent}%`} />
            <KeyFigure tone="emerald" icon={<ArrowDownToLine />} label={tr("dash.cashReceived")} value={money.compact(t.monthHaptaCashPaise ?? 0)} />
            <KeyFigure tone="pink" icon={<Percent />} label={tr("dash.interestCredited")} value={money.compact(t.interestThisMonthPaise ?? 0)} />
          </div>
          <div className="hidden lg:block">{glanceCards}</div>
        </section>
      )}

      {/* ---- what people come here to do, big and near the top */}
      {quick.length > 0 && (
        <section className="mt-4" aria-label={tr("ax.shortcuts")}>
          <QuickGrid actions={quick.slice(0, 8)} compact />
        </section>
      )}

      <div className="mt-4 empty:hidden [&>*]:mb-0">
        <NextMeeting orgId={orgId} meeting={d.nextMeeting} runToday={org.status === "active" && can(org, "payments.record") ? todayISO(org.settings.timezone) : undefined} />
        <PushStatus variant="nudge" />
      </div>
      {backupTitle && (
        <section aria-label={backupTitle} className="mt-4 flex flex-col gap-3 rounded-2xl bg-card p-3 shadow-card ring-2 ring-emerald-500/25 sm:flex-row sm:items-center">
          <span className="flex min-w-0 flex-1 items-start gap-3">
            <IconChip tone="emerald">
              <DatabaseBackup />
            </IconChip>
            <span className="min-w-0 text-sm">
              <b className="block">{backupTitle}</b>
              <span className="hidden text-xs text-muted-foreground sm:inline">{tr("dash.backupWhy")}</span>
            </span>
          </span>
          <ExportCsvButton href={`/api/backup?orgId=${orgId}`} className="h-10 shrink-0" refreshAfter>
            <DatabaseBackup /> {tr("dash.backupNow")}
          </ExportCsvButton>
        </section>
      )}

      {!noMoneyYet && !setupOpen ? <FullHisab>{details}</FullHisab> : details}
      <PersonalHisabCard />
    </>
  );
}

/** A figure on the phone's home: small, tappable. */
function KeyFigure({ href, tone, icon, label, value, warn = false }: { href?: string; tone: Tone; icon: ReactNode; label: string; value: ReactNode; /** still to be collected */ warn?: boolean }) {
  const inside = (
    <>
      <IconChip tone={tone} size="sm">
        {icon}
      </IconChip>
      <span className="min-w-0">
        <span className="block text-xs leading-tight text-muted-foreground">{label}</span>
        <span data-slot="stat-value" className={cn("block text-lg leading-tight font-bold", warn && "text-warning-ink")}>
          {value}
        </span>
      </span>
    </>
  );
  const look = "flex items-center gap-2.5 rounded-2xl bg-card px-3 py-2.5 shadow-card ring-1 ring-foreground/[0.06]";
  return href ? (
    <Link href={href} className={cn(look, "active:bg-muted")}>
      {inside}
    </Link>
  ) : (
    <div className={look}>{inside}</div>
  );
}

function txKind(type: string): { tone: Tone; icon: React.ReactNode } {
  if (/withdraw/.test(type)) return { tone: "rose", icon: <ArrowUpFromLine /> };
  if (/fund_loan|upad/.test(type)) return { tone: "orange", icon: <HandCoins /> };
  if (/interest/.test(type)) return { tone: "pink", icon: <Percent /> };
  if (/expense/.test(type)) return { tone: "pink", icon: <Receipt /> };
  if (/transfer|adjust/.test(type)) return { tone: "slate", icon: <Wallet /> };
  return { tone: "emerald", icon: <ArrowDownToLine /> };
}

/** "Opening ₹1,000 + hapta ₹9,000 + interest ₹10 − withdrawn ₹500" — how the total member balances is made up. */
function BalanceParts({ parts, tr, money }: { tr: T; money: MoneyFmt; parts?: { openingPaise: number; haptaPaise: number; interestPaise: number; withdrawalsPaise: number; otherPaise: number } }) {
  if (!parts) return <>{tr("dash.owedToMembers")}</>;
  const plus = [
    [tr("dash.opening"), parts.openingPaise],
    [tr("dash.hapta"), parts.haptaPaise],
    [tr("dash.interestLower"), parts.interestPaise],
  ].filter(([, v]) => (v as number) !== 0) as [string, number][];
  return (
    <span className="leading-relaxed">
      {plus.map(([l, v], i) => (
        <span key={l}>
          {i > 0 && " + "}
          {i === 0 ? l.charAt(0).toUpperCase() + l.slice(1) : l} <span className="font-semibold text-foreground">{money.short(v)}</span>
        </span>
      ))}
      {plus.length === 0 && tr("dash.owedToMembers")}
      {parts.withdrawalsPaise !== 0 && (
        <>
          {" "}
          − {tr("dash.withdrawn")} <span className="font-semibold text-rose-600 dark:text-rose-300">{money.short(parts.withdrawalsPaise)}</span>
        </>
      )}
      {parts.otherPaise !== 0 && (
        <>
          {" "}
          {parts.otherPaise > 0 ? "+" : "−"} {tr("dash.adjustments")} <span className="font-semibold text-foreground">{money.short(Math.abs(parts.otherPaise))}</span>
        </>
      )}
    </span>
  );
}

/**
 * Everything the Mandal has or is owed — cash, upad still out, hapta not yet paid and upad interest
 * due — shared equally by the active members.
 */
function MemberShare({ cashPaise, upadPaise, pendingHaptaPaise, upadInterestPaise, members, shares, tr, money }: { tr: T; money: MoneyFmt; cashPaise: number; upadPaise: number; pendingHaptaPaise: number; upadInterestPaise: number; members: number; shares: number }) {
  const total = cashPaise + upadPaise + pendingHaptaPaise + upadInterestPaise;
  // members paying several haptas count once per hapta
  const byShares = shares !== members;
  const parts = byShares ? shares : members;
  const each = parts > 0 ? Math.floor(total / parts) : 0;
  const rows: [string, number, Tone][] = [
    [tr("dash.shareCash"), cashPaise, "emerald"],
    [tr("dash.shareUpad"), upadPaise, "orange"],
    [tr("dash.shareHapta2"), pendingHaptaPaise, "indigo"],
    [tr("dash.shareInterest"), upadInterestPaise, "amber"],
  ];
  return (
    <Card className="mt-3 gap-0 p-0 md:flex-row" aria-label={tr("ax.share")}>
      <div className="bg-hero-green flex flex-col justify-center gap-1 p-5 md:w-72 md:shrink-0">
        <p className="text-sm font-medium text-white/85">{byShares ? tr("dash.shareHapta") : tr("dash.shareMember")}</p>
        <p className="text-4xl font-extrabold tracking-tight tabular-nums">{money.short(each)}</p>
        <p className="text-sm text-white/85">
          {byShares ? tr("dash.shareDivShares", { total: money.short(total), shares, n: members }) : tr("dash.shareDiv", { total: money.short(total), n: members })}
        </p>
        {byShares && <p className="mt-1 text-xs text-white/75">{tr("dash.share3", { amount: money.short(each * 3) })}</p>}
      </div>
      <div className="flex-1 p-4 sm:px-5">
        <ul className="divide-y text-sm">
          {rows.map(([l, v, tone]) => (
            <li key={l} className="flex items-center justify-between gap-3 py-2">
              <span className="flex items-center gap-2.5">
                <span className={cn("size-2.5 rounded-full", TONE_DOT[tone])} />
                {l}
              </span>
              <Money paise={v} short className={cn("font-semibold", v === 0 && "text-muted-foreground")} />
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 py-2 font-bold">
            <span>{tr("dash.shareTotal")}</span>
            <Money paise={total} short />
          </li>
        </ul>
        <p className="mt-1 text-xs text-muted-foreground">
          {byShares ? tr("dash.shareNoteShares") : tr("dash.shareNoteMembers")}
        </p>
      </div>
    </Card>
  );
}

const TONE_DOT: Partial<Record<Tone, string>> = { emerald: "bg-emerald-500", orange: "bg-orange-500", indigo: "bg-indigo-500", amber: "bg-amber-500" };
