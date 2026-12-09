"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, CalendarClock, ChevronLeft, ChevronRight, NotebookPen, PiggyBank, Target } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { SummaryBand } from "@/components/app/summary-band";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { IconChip, ProgressBar, SectionTitle } from "@/components/app/bits";
import { buttonVariants } from "@/components/ui/button";
import { useLang, useT } from "@/i18n/client";
import { monthName, type T } from "@/i18n/core";
import { TONE_SOLID } from "@/lib/tones";
import { formatDate, formatDateTime, formatINR, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AddEntryTiles, EntryRow } from "./entry-dialog";
import { DailyChart } from "./charts";
import { categoryName, walletName, type CategoryTotal } from "./types";
import { CategoryIcon, WALLET_TONE, WalletIcon } from "./icons";
import { SectionTiles } from "./personal-nav";
import { BudgetBar, Card } from "./server-bits";
import { ReminderCard } from "./reminders";
import { netWorth, occasionStatus, overview, shiftMonth, udharTotals, type MandalSnapshot } from "./offline/model";
import { MonthCardButton, NudgeControl } from "./month-card";
import { OccasionCard } from "./occasions";
import { monthBill } from "./offline/household";
import { reminderList } from "./offline/local";
import { usePersonalStore } from "./offline/store";
import { OfflineGate, useLocalBook, pushQuery } from "./offline/personal-offline";

/** Spending (or income) by category, biggest first, as bars. */
function CategoryBars({ rows, total, t, empty }: { rows: CategoryTotal[]; total: number; t: T; empty: string }) {
  if (!rows.length) return <p className="py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r, i) => {
        const pct = total ? Math.round((r.totalPaise / total) * 100) : 0;
        return (
          <li key={r.category?._id ?? i}>
            <Link href={r.category ? `/personal/categories/${r.category._id}` : "/personal/categories"} className="-mx-1.5 block rounded-xl px-1.5 py-1 hover:bg-muted/50">
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  <IconChip tone={r.category?.tone ?? "slate"} size="sm" className="size-7 rounded-lg [&_svg]:size-3.5">
                    <CategoryIcon category={r.category} />
                  </IconChip>
                  <span className="truncate">{categoryName(t, r.category)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{pct}%</span>
                </span>
                <Money paise={r.totalPaise} className="font-semibold" />
              </div>
              <ProgressBar value={pct} className="h-2" barClassName={TONE_SOLID[r.category?.tone ?? "slate"].split(" ")[0]} label={categoryName(t, r.category)} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The person's savings and dues in each Mandal, next to their own money — and what they really
 * own once both are counted. Shown from the last copy when offline (read only: Mandal hisab is
 * never changed from here).
 */
function MyMandalsCard({ snap, walletTotalPaise, udharNetPaise, t }: { snap: MandalSnapshot; walletTotalPaise: number; udharNetPaise: number; t: T }) {
  const w = netWorth(walletTotalPaise, snap, udharNetPaise);
  if (!w.items.length) return null;
  return (
    <section className="mb-5 rounded-2xl bg-card p-4 shadow-card ring-1 ring-violet-500/20" aria-label={t("ph.myMandals.title")}>
      <SectionTitle action={<Link href="/my-mandals" className="text-xs font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>
        <span className="flex items-center gap-2">
          <Building2 className="size-4 text-violet-600 dark:text-violet-400" /> {t("ph.myMandals.title")}
        </span>
      </SectionTitle>
      <ul className="flex flex-col divide-y divide-foreground/[0.06]">
        {w.items.map((m) => (
          <li key={m.organizationId} className="py-2.5 first:pt-0">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-semibold">{m.name}</span>
              <span className="shrink-0 text-right">
                <span className="block text-[11px] text-muted-foreground">{t("ph.myMandals.savings")}</span>
                <Money paise={m.savingsPaise} className="text-sm font-bold text-success" />
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              {m.upadPaise > 0 && <span>{t("ph.myMandals.upad", { amount: formatINR(m.upadPaise) })}</span>}
              {m.payNowPaise > 0 ? (
                <span className="font-semibold text-destructive">{t("ph.myMandals.payNow", { amount: formatINR(m.payNowPaise) })}</span>
              ) : (
                <span>{t("ph.myMandals.nothingDue")}</span>
              )}
              {m.nextHapta && (
                <span className="flex items-center gap-1">
                  <CalendarClock className="size-3" />
                  {t("ph.myMandals.next", { date: formatDate(m.nextHapta.dueDate), amount: formatINR(m.nextHapta.amountPaise) })}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl bg-violet-500/8 p-3 ring-1 ring-violet-500/15">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{t("ph.myMandals.own")}</span>
          <Money paise={w.netPaise} colored={w.netPaise < 0} className="text-lg font-extrabold" />
        </div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {t("ph.myMandals.ownSum", { wallets: formatINR(walletTotalPaise, { decimals: false }), savings: formatINR(w.savingsPaise, { decimals: false }), owed: formatINR(w.owedPaise, { decimals: false }) })}
          {w.udharNetPaise !== 0 && ` ${w.udharNetPaise > 0 ? "+" : "−"} ${t("ph.myMandals.udhar", { amount: formatINR(Math.abs(w.udharNetPaise), { decimals: false }) })}`}
        </p>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">{t("ph.myMandals.asOf", { time: formatDateTime(snap.at) })}</p>
    </section>
  );
}

/**
 * The Personal Hisab home page, worked out on this device from its copy of the book — so it
 * opens, and stays up to date as entries are added, with or without internet.
 */
export function PersonalHome() {
  return (
    <OfflineGate>
      <Home />
    </OfflineGate>
  );
}

function Home() {
  const t = useT();
  const lang = useLang();
  const sp = useSearchParams();
  const s = usePersonalStore();
  const book = useLocalBook();
  const raw = sp.get("month");
  const month = raw && /^\d{4}-\d{2}$/.test(raw) ? raw : undefined;
  const today = todayISO();
  const o = useMemo(() => overview(s.book!, s.entries, today, month), [s.book, s.entries, today, month]);
  const rem = useMemo(() => reminderList(s.book!, today), [s.book, today]);
  const sync = s.book!.mandalSync;
  const comingUp = rem.reminders.filter((r) => r.status === "overdue" || r.status === "today" || r.status === "soon").slice(0, 4);
  const m = o.monthTotals;
  const hh = (s.book!.household ?? []).filter((h) => !h.isArchived);
  const ud = udharTotals(s.book!.udhar);
  const hhSoFar = hh.length ? hh.reduce((a, h) => a + monthBill(h, today.slice(0, 7), today).amountPaise, 0) : null;
  const isThisMonth = o.month === o.today.slice(0, 7);
  // an occasion on now, or starting within three weeks
  const occasion = (s.book!.occasions ?? []).map((x) => ({ x, st: occasionStatus(x, s.entries, today) })).filter(({ st }) => st.state === "on" || (st.state === "upcoming" && (st.daysToGo ?? 99) <= 21)).sort((a, b) => a.x.from.localeCompare(b.x.from))[0]?.x;
  const nothingYet = o.recent.length === 0;
  const goMonth = (n: number) => pushQuery({ month: shiftMonth(o.month, n) === today.slice(0, 7) ? null : shiftMonth(o.month, n) });

  return (
    <>
      <PageHeader title={t("ph.title")} description={t("ph.desc")} />

      <SummaryBand
        tone="green"
        icon={<PiggyBank />}
        label={t("ph.totalBalance")}
        value={<Money paise={o.totalBalancePaise} />}
        sub={t("ph.balanceToday")}
        statsLabel={isThisMonth ? t("ph.monthOnlyThis", { month: monthName(lang, o.month) }) : t("ph.monthOnly", { month: monthName(lang, o.month) })}
        statsNote={t("ph.monthOnlyNote", { month: monthName(lang, o.month) })}
        stats={[
          { label: t("ph.moneyIn"), value: <Money paise={m.incomePaise} short /> },
          { label: t("ph.spent"), value: <Money paise={m.expensePaise} short /> },
          { label: m.netPaise < 0 ? t("ph.overspent") : t("ph.saved"), value: <Money paise={m.netPaise} short /> },
        ]}
      />

      {!nothingYet && (
        <div className="-mt-2 mb-4 flex justify-end">
          <MonthCardButton o={o} />
        </div>
      )}

      <AddEntryTiles book={book} openType={sp.get("add") ?? undefined} />

      {s.book!.isMain && !s.book!.settings.nudgeTime && !nothingYet && <NudgeControl time={null} card />}

      <div className="mb-5">
        <SectionTiles
          stats={{
            wallets: formatINR(o.totalBalancePaise, { decimals: false }),
            categories: t("ph.sections.categoriesStat", { n: book.categories.filter((k) => !k.isArchived).length }),
            reminders: comingUp.length ? t("ph.rem.comingStat", { n: comingUp.length }) : undefined,
            budgets: o.overallBudget ? t("ph.budget.left", { amount: formatINR(Math.max(0, o.overallBudget.budgetPaise - o.overallBudget.spentPaise), { decimals: false }) }) : undefined,
            udhar: ud.getPaise || ud.givePaise ? [ud.getPaise ? t("ph.ud.homeGet", { amount: formatINR(ud.getPaise, { decimals: false }) }) : null, ud.givePaise ? t("ph.ud.homeGive", { amount: formatINR(ud.givePaise, { decimals: false }) }) : null].filter(Boolean).join(" · ") : undefined,
            occasions: occasion ? occasion.name : undefined,
            household: hhSoFar === null ? undefined : `${formatINR(hhSoFar, { decimals: false })} ${t("ph.hh.soFar")}`,
            report: m.netPaise >= 0 ? `${t("ph.saved")} ${formatINR(m.netPaise, { decimals: false })}` : undefined,
          }}
        />
      </div>

      {sync && !sync.enabled && sync.mandals.some((x) => x.supported) && (
        <Link href="/personal/wallets#mandal" className="mb-5 flex items-center gap-3 rounded-2xl bg-violet-500/8 p-3.5 ring-1 ring-violet-500/20 transition-colors hover:bg-violet-500/12">
          <IconChip tone="violet" size="sm">
            <Building2 />
          </IconChip>
          <span className="min-w-0 flex-1 text-sm">
            <b>{t("ph.mandal.nudgeTitle")}</b>
            <span className="block text-xs text-muted-foreground">{t("ph.mandal.nudgeDesc")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      )}

      {occasion && (
        <section className="mb-5" aria-label={occasion.name}>
          <SectionTitle action={<Link href="/personal/occasions" className="text-xs font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.oc.title")}</SectionTitle>
          <OccasionCard o={occasion} book={s.book!} entries={s.entries} today={today} compact />
        </section>
      )}

      {s.book!.isMain && s.book!.mandals && <MyMandalsCard snap={s.book!.mandals} walletTotalPaise={o.totalBalancePaise} udharNetPaise={ud.netPaise} t={t} />}

      {comingUp.length > 0 && (
        <section className="mb-5" aria-label={t("ph.rem.comingUp")}>
          <SectionTitle action={<Link href="/personal/reminders" className="text-xs font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.rem.comingUp")}</SectionTitle>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {comingUp.map((r) => (
              <Link key={r._id} href="/personal/reminders" className="block rounded-2xl transition-transform active:scale-[0.99]">
                <ReminderCard r={r} categories={book.categories} wallets={book.wallets} compact />
              </Link>
            ))}
          </div>
        </section>
      )}

      {nothingYet ? (
        <EmptyState icon={<NotebookPen />} title={t("ph.emptyTitle")} description={t("ph.emptyDesc")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* month switcher + today */}
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => goMonth(-1)} aria-label={t("ph.prevMonth")} className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
                <ChevronLeft />
              </button>
              <div className="text-center">
                <p className="font-bold">{monthName(lang, o.month)}</p>
                {m.previousExpensePaise > 0 && <p className="text-xs text-muted-foreground">{t("ph.lastMonthSpent", { amount: formatINR(m.previousExpensePaise) })}</p>}
              </div>
              {isThisMonth ? (
                <span className="size-9" />
              ) : (
                <button type="button" onClick={() => goMonth(1)} aria-label={t("ph.nextMonth")} className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
                  <ChevronRight />
                </button>
              )}
            </div>
            {isThisMonth && (
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-rose-500/8 px-3 py-2 ring-1 ring-rose-500/15">
                  <p className="text-xs text-muted-foreground">{t("ph.todaySpent")}</p>
                  <Money paise={o.todayTotals.expensePaise} className="text-base font-bold" />
                </div>
                <div className="rounded-xl bg-emerald-500/8 px-3 py-2 ring-1 ring-emerald-500/15">
                  <p className="text-xs text-muted-foreground">{t("ph.todayReceived")}</p>
                  <Money paise={o.todayTotals.incomePaise} className="text-base font-bold text-success" />
                </div>
              </div>
            )}
            {m.expensePaise > 0 && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-semibold text-muted-foreground">{t("ph.daily")}</p>
                <DailyChart days={o.days} />
              </div>
            )}
          </Card>

          {/* budgets */}
          {(o.overallBudget || o.budgets.length > 0) && (
            <Card>
              <SectionTitle action={<Link href="/personal/budgets" className="text-xs font-semibold text-primary hover:underline">{t("ph.manage")}</Link>}>
                <span className="flex items-center gap-2">
                  <Target className="size-4 text-primary" /> {t("ph.budget.title")}
                </span>
              </SectionTitle>
              <ul className="flex flex-col gap-3">
                {o.overallBudget && (
                  <li>
                    <BudgetBar label={t("ph.budget.overall")} spent={o.overallBudget.spentPaise} budget={o.overallBudget.budgetPaise} t={t} />
                  </li>
                )}
                {o.budgets.map((b) => (
                  <li key={b.category._id}>
                    <BudgetBar label={categoryName(t, b.category)} spent={b.spentPaise} budget={b.budgetPaise} t={t} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <SectionTitle action={<Link href="/personal/categories" className="text-xs font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.spendingBy")}</SectionTitle>
            <CategoryBars rows={o.spending} total={m.expensePaise} t={t} empty={t("ph.noSpending")} />
          </Card>

          {o.income.length > 0 && (
            <Card>
              <SectionTitle>{t("ph.incomeBy")}</SectionTitle>
              <CategoryBars rows={o.income} total={m.incomePaise} t={t} empty={t("ph.noIncome")} />
            </Card>
          )}

          {/* wallets */}
          <Card>
            <SectionTitle action={<Link href="/personal/wallets" className="text-xs font-semibold text-primary hover:underline">{t("ph.manage")}</Link>}>{t("ph.wallets")}</SectionTitle>
            <ul className="flex flex-col gap-1">
              {o.wallets.map((w) => (
                <li key={w._id}>
                  <Link href={`/personal/wallets/${w._id}`} className={cn("flex items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-muted/50", w.isArchived && "opacity-60")}>
                    <IconChip tone={WALLET_TONE[w.kind]} size="sm">
                      <WalletIcon kind={w.kind} />
                    </IconChip>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{walletName(t, w)}</span>
                    <Money paise={w.balancePaise} colored={w.balancePaise < 0} className="text-sm font-semibold" />
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            {!o.overallBudget && o.budgets.length === 0 && (
              <Link href="/personal/budgets" className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                <Target className="size-3.5" /> {t("ph.budget.setOne")}
              </Link>
            )}
          </Card>

          {/* recent */}
          <Card className="lg:col-span-2">
            <SectionTitle action={<Link href="/personal/entries" className="text-xs font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.recent")}</SectionTitle>
            <div className="-mx-2 flex flex-col">
              {o.recent.map((e) => (
                <EntryRow key={e._id} entry={e} book={book} showDate />
              ))}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
