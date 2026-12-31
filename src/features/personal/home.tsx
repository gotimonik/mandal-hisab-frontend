"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bell, Building2, Calculator, CalendarClock, CalendarRange, ChevronLeft, ChevronRight, Mic, NotebookPen, PiggyBank, Plus, Target } from "lucide-react";
import { toast } from "sonner";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { IconChip, ProgressBar, SectionTitle } from "@/components/app/bits";
import { buttonVariants } from "@/components/ui/button";
import { useLang, useT } from "@/i18n/client";
import { monthName, type T } from "@/i18n/core";
import { TONE_SOLID } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime, formatINR, newIdempotencyKey, paiseToRupeeInput, todayISO } from "@/lib/format";
import { AddEntryTiles, EntryRow, NewEntryDialog, type Book } from "./entry-dialog";
import { GoalCard } from "./goals";
import { goalStatus } from "./goal-status";
import { useVoice } from "@/features/collect-day/use-voice";
import { DailyChart } from "./charts";
import { categoryName, type CategoryTotal } from "./types";
import { CategoryIcon } from "./icons";
import { Card } from "./server-bits";
import { ReminderCard } from "./reminders";
import { frequentEntries, monthRange, netWorth, mondayOf, occasionStatus, overview, shiftDay, shiftMonth, udharTotals, weekSpending, type Frequent, type MandalSnapshot, type RawEntry } from "./offline/model";
import { PageTiles } from "./personal-nav";
import { WhatsNew, type FeatureId } from "@/components/app/whats-new";
import { FamilySpent } from "./family";
import { Alerts, CashAsk, SpendNumber } from "./spend";
import { spendPlan } from "./offline/spend-plan";
import { isJoined } from "./family-rules";
import { VsLastMonth } from "./vs-last-month";
import { MonthCardButton, NudgeControl } from "./month-card";
import { OccasionCard } from "./occasions";
import { monthBill } from "./offline/household";
import { reminderList } from "./offline/local";
import { addEntry, deleteEntry, usePersonalStore } from "./offline/store";
import { OfflineGate, useLocalBook, pushQuery } from "./offline/personal-offline";

/**
 * Spending (or income) by category, biggest first, as bars. With `budgets`, a category that has a
 * monthly budget shows how much of that budget is used (bar and %); the rest show their share of
 * the month's total, labelled so the two are never confused.
 */
export function CategoryBars({ rows, total, t, empty, budgets = false }: { rows: CategoryTotal[]; total: number; t: T; empty: string; budgets?: boolean }) {
  if (!rows.length) return <p className="py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r, i) => {
        const budget = budgets ? (r.category?.monthlyBudgetPaise ?? 0) : 0;
        const pct = budget ? Math.round((r.totalPaise / budget) * 100) : total ? Math.round((r.totalPaise / total) * 100) : 0;
        const bar = budget ? (pct > 100 ? "bg-destructive" : pct >= 80 ? "bg-amber-500" : TONE_SOLID[r.category?.tone ?? "slate"].split(" ")[0]) : TONE_SOLID[r.category?.tone ?? "slate"].split(" ")[0];
        return (
          <li key={r.category?._id ?? i}>
            <Link href={r.category ? `/personal/categories/${r.category._id}` : "/personal/categories"} className="-mx-1.5 block rounded-xl px-1.5 py-1 hover:bg-muted/50">
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  <IconChip tone={r.category?.tone ?? "slate"} size="sm" className="size-7 rounded-lg [&_svg]:size-3.5">
                    <CategoryIcon category={r.category} />
                  </IconChip>
                  <span className="truncate">{categoryName(t, r.category)}</span>
                  <span className={cn("shrink-0 text-xs", budget && pct > 100 ? "font-semibold text-destructive" : budget && pct >= 80 ? "font-semibold text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
                    {budget ? t("ph.bars.ofBudget", { pct }) : budgets ? t("ph.bars.ofSpending", { pct }) : `${pct}%`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <Money paise={r.totalPaise} short className="font-semibold" />
                  {budget > 0 && <span className="block text-[11px] text-muted-foreground">{t("ph.bars.budgetOf", { amount: formatINR(budget, { decimals: false }) })}</span>}
                </span>
              </div>
              <ProgressBar value={Math.min(100, pct)} className="h-2" barClassName={bar} label={categoryName(t, r.category)} />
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

const PERSONAL_NEW: FeatureId[] = ["spend", "loans", "family", "week"];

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
  const family = s.book!.family;
  const hh = (s.book!.household ?? []).filter((h) => !h.isArchived);
  const ud = udharTotals(s.book!.udhar);
  const hhSoFar = hh.length ? hh.reduce((a, h) => a + monthBill(h, today.slice(0, 7), today).amountPaise, 0) : null;
  const isThisMonth = o.month === o.today.slice(0, 7);
  // an occasion on now, or starting within three weeks
  const occasion = (s.book!.occasions ?? []).map((x) => ({ x, st: occasionStatus(x, s.entries, today) })).filter(({ st }) => st.state === "on" || (st.state === "upcoming" && (st.daysToGo ?? 99) <= 21)).sort((a, b) => a.x.from.localeCompare(b.x.from))[0]?.x;
  const nothingYet = o.recent.length === 0;
  // what can be spent today, once the salary's day is set (never in a family book)
  const plan = useMemo(() => spendPlan(s.book!, s.entries, today), [s.book, s.entries, today]);
  const goMonth = (n: number) => pushQuery({ month: shiftMonth(o.month, n) === today.slice(0, 7) ? null : shiftMonth(o.month, n) });

  // the money you have, split the way people think of it: cash in hand, and money in the bank / UPI
  const live = o.wallets.filter((w) => !w.isArchived);
  const cashPaise = live.filter((w) => w.kind === "cash").reduce((a, w) => a + w.balancePaise, 0);
  const otherPaise = o.totalBalancePaise - cashPaise;
  // days left in this month, today included (for "about ₹X a day")
  const daysLeft = isThisMonth ? new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate() - Number(today.slice(8, 10)) + 1 : 0;
  const budget = o.overallBudget;
  const budgetLeft = budget ? budget.budgetPaise - budget.spentPaise : 0;
  const budgetPct = budget && budget.budgetPaise > 0 ? Math.min(100, Math.round((budget.spentPaise / budget.budgetPaise) * 100)) : 0;
  const due = comingUp.length;
  const perDay = budget && budgetLeft > 0 && daysLeft > 0 ? Math.floor(budgetLeft / daysLeft / 100) * 100 : 0;
  const yesterday = shiftDay(today, -1);
  const week = weekSpending(s.entries, mondayOf(today), today);
  const yesterdayPaise = s.entries.reduce((a, e) => (e.type === "expense" && e.date === yesterday ? a + e.amountPaise : a), 0);

  return (
    <>
      {/* phones start with the money: reminders due show below it, and all of them are under More */}
      <header className="mb-4 flex items-center justify-between gap-3 max-lg:sr-only">
        <div className="min-w-0">
          <p className="text-[0.9375rem] text-muted-foreground">{t("ph.home.hello")}</p>
          <h1 className="truncate text-[1.625rem] leading-tight font-extrabold tracking-tight">{t("ph.home.title")}</h1>
        </div>
        <Link href="/personal/reminders" aria-label={due ? t("ph.home.remindersN", { n: due }) : t("ph.tabs.reminders")} className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-card ring-1 ring-border">
          <Bell className="size-[1.375rem]" />
          {due > 0 && <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-destructive text-[11px] font-bold text-white">{due}</span>}
        </Link>
      </header>

      {/* the money you have */}
      <section aria-label={family ? family.people.map((p) => p.name).join(", ") : t("ph.home.have")} className="bg-hero mb-3 flex flex-col gap-3.5 rounded-3xl p-5">
        {/* a family book is mostly what everyone spent: the month's spending first (its wallets only once money is put in them) */}
        {plan ? (
          <Link href="/personal/spend" className="flex items-center gap-3 active:opacity-80">
            <span className="min-w-0 flex-1">
              <SpendNumber plan={plan} />
            </span>
            <ChevronRight className="size-6 shrink-0 text-white/70" />
          </Link>
        ) : (
          <>
        <p className="text-[0.9375rem] text-white/80">{family ? t("fam.spentIn", { month: monthName(lang, o.month) }) : t("ph.home.have")}</p>
        <Money paise={family ? m.expensePaise : o.totalBalancePaise} short className="text-[2.5rem] leading-none font-extrabold" />
          </>
        )}
        <div className={cn("flex flex-wrap gap-2 text-sm", family && o.totalBalancePaise <= 0 && "hidden")}>
          {plan && plan.keptPaise + plan.goalsPaise > 0 && (
            <Link href="/personal/spend" className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/15">
              {t("safe.kept")} <b>{formatINR(Math.round((plan.keptPaise + plan.goalsPaise) / 100) * 100, { decimals: false })}</b>
            </Link>
          )}
          <Link href="/personal/wallets" className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/15">
            {t("ph.home.cash")} <Money paise={cashPaise} short className="font-bold" />
          </Link>
          {live.some((w) => w.kind !== "cash") && (
            <Link href="/personal/wallets" className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/15">
              {t("ph.home.other")} <Money paise={otherPaise} short className="font-bold" />
            </Link>
          )}
          {/* udhar is outside the wallets: shown beside them, not added in */}
          {(ud.getPaise > 0 || ud.givePaise > 0) && (
            <Link href="/personal/udhar" className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/15">
              {t("ph.ud.title")}
              {ud.getPaise > 0 && <b className="ml-1">+{formatINR(ud.getPaise, { decimals: false })}</b>}
              {ud.givePaise > 0 && <b className="ml-1">−{formatINR(ud.givePaise, { decimals: false })}</b>}
            </Link>
          )}
        </div>
        {(ud.getPaise > 0 || ud.givePaise > 0) && <p className="-mt-1.5 text-xs text-white/70">{t("ph.ud.heroNote")}</p>}
        <VoiceQuickAdd book={book} />
      </section>

      {plan && <Alerts plan={plan} className="mb-3" />}
      {plan && <CashAsk wallets={o.wallets} bookId={s.book!.bookId} />}
      {!nothingYet && <WhatsNew ids={family ? PERSONAL_NEW.filter((x) => x !== "family" && x !== "spend") : plan ? PERSONAL_NEW.filter((x) => x !== "spend") : PERSONAL_NEW} className="mb-3" />}

      {isThisMonth && <AddAgain entries={s.entries} book={book} today={today} />}

      {/* today: what the day has cost so far, and what the budget still allows a day */}
      {isThisMonth && !nothingYet && (
        <div className="mb-3 overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
        <Link href="/personal/entries" className="flex items-center gap-3 p-4 active:bg-muted">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-muted-foreground">{t("pday.spentToday")}</span>
            <Money paise={o.todayTotals.expensePaise} short className="block text-2xl leading-tight font-extrabold" />
            <span className="block text-[13px] text-muted-foreground">{t("pday.spentYesterday", { amount: formatINR(yesterdayPaise, { decimals: yesterdayPaise % 100 !== 0 }) })}</span>
          </span>
          {perDay > 0 && !plan && (
            <span className="shrink-0 rounded-2xl bg-emerald-500/10 px-3 py-2 text-right text-emerald-800">
              <b className="block text-[0.9375rem] tabular-nums">{t("pday.todayCan", { amount: formatINR(perDay, { decimals: false }) })}</b>
              <span className="block text-xs">{t("pday.todayCanSub")}</span>
            </span>
          )}
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
        </Link>
        {week.spentPaise > 0 && (
          <Link href="/personal/week" className="mx-4 flex min-h-12 items-center gap-3 border-t border-border text-sm active:opacity-70">
            <span className="min-w-0 flex-1 font-semibold text-muted-foreground">{t("pweek.this")}</span>
            <Money paise={week.spentPaise} short className="text-[0.9375rem] font-extrabold" />
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
          </Link>
        )}
        </div>
      )}

      <FamilySpent />

      {/* bills and rent due soon: before the totals */}
      {comingUp.length > 0 && (
        <section className="mb-4" aria-label={t("ph.rem.comingUp")}>
          <SectionTitle action={<Link href="/personal/reminders" className="text-sm font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.rem.comingUp")}</SectionTitle>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {comingUp.map((r) => (
              <Link key={r._id} href="/personal/reminders" className="block rounded-2xl transition-transform active:scale-[0.99]">
                <ReminderCard r={r} categories={book.categories} wallets={book.wallets} compact />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* on a computer there's no bottom bar: add here (on phones the big + does it; ?add= still opens it) */}
      <div className="hidden lg:block">
        <AddEntryTiles book={book} openType={sp.get("add") ?? undefined} />
      </div>

      {/* the month: in, out and what is left of it, against last month and the budget */}
      <section aria-label={monthName(lang, o.month)} className="mb-4 rounded-[20px] bg-card p-4 ring-1 ring-border">
        <div className="-mt-1.5 mb-2 -ml-2 flex items-center">
          <button type="button" onClick={() => goMonth(-1)} aria-label={t("ph.prevMonth")} className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ChevronLeft />
          </button>
          <h2 className="text-[1.0625rem] font-extrabold">{monthName(lang, o.month)}</h2>
          {!isThisMonth && (
            <button type="button" onClick={() => goMonth(1)} aria-label={t("ph.nextMonth")} className={buttonVariants({ variant: "ghost", size: "icon" })}>
              <ChevronRight />
            </button>
          )}
          {!nothingYet && <MonthCardButton o={o} className="ms-auto -mr-1.5" iconOnly />}
        </div>
        <div className="grid grid-cols-3 divide-x divide-border">
          {[
            { label: t("pday.inShort"), paise: m.incomePaise, cls: "text-[#0e6b4a]", href: `/personal/entries?month=${o.month}&type=income` },
            { label: t("pday.outShort"), paise: m.expensePaise, cls: "text-destructive", href: `/personal/entries?month=${o.month}&type=expense` },
            { label: m.netPaise < 0 ? t("pday.overShort") : t("pday.savedShort"), paise: Math.abs(m.netPaise), cls: m.netPaise < 0 ? "text-destructive" : "", href: `/personal/entries?month=${o.month}` },
          ].map((x) => (
            <Link key={x.label} href={x.href} className="min-w-0 px-2 py-1 first:pl-0 last:pr-0 active:opacity-70">
              <span className="block text-[13px] text-muted-foreground">{x.label}</span>
              <Money paise={Math.round(x.paise / 100) * 100} short className={cn("text-[1.0625rem] font-extrabold tracking-tight min-[380px]:text-lg", x.cls)} />
            </Link>
          ))}
        </div>
        {m.expensePaise > 0 && <VsLastMonth entries={s.entries} month={o.month} today={today} className="mt-2.5" />}
        {budget ? (
          <Link href="/personal/budgets" className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-bold">{t("ph.home.budget")}</span>
              <span className="font-bold tabular-nums">
                <Money paise={budget.spentPaise} short /> <span className="font-medium text-muted-foreground">{t("ph.home.of", { amount: formatINR(budget.budgetPaise, { decimals: false }) })}</span>
              </span>
            </span>
            <ProgressBar value={budgetPct} className="h-2.5" barClassName={budgetLeft < 0 ? "bg-destructive" : budgetPct >= 90 ? "bg-gold" : "bg-primary"} label={t("ph.home.budget")} />
            <b className={cn("text-sm", budgetLeft < 0 ? "text-destructive" : "text-[#0e6b4a]")}>{t(budgetLeft < 0 ? "ph.home.over" : "ph.home.left", { amount: formatINR(Math.abs(budgetLeft), { decimals: false }) })}</b>
          </Link>
        ) : isJoined(family, s.user) ? null : (
          <Link href="/personal/budgets" className="mt-3 -mb-1.5 flex min-h-11 items-center gap-2 border-t border-border pt-1.5 text-sm font-semibold text-primary">
            <Target className="size-[1.125rem]" /> {t("ph.budget.setOne")}
            <ChevronRight className="ms-auto size-5 text-muted-foreground" />
          </Link>
        )}
      </section>

      {/* every page, one tap away */}
      <section className="mb-4 lg:hidden" aria-label={t("pday.openAnything")}>
        <SectionTitle>{t("pday.openAnything")}</SectionTitle>
        <div className="rounded-[20px] bg-card px-1 py-2 ring-1 ring-border">
          <PageTiles keys={["spend", "loans", "family", "week", "wallets", "report", "budgets", "reminders", "household", "goals", "passbook", "tools"]} label={t("pday.openAnything")} />
        </div>
      </section>

      {/* udhar and household: once there is something in them */}
      {(ud.getPaise > 0 || ud.givePaise > 0 || hhSoFar !== null) && (
        <section className="mb-4 grid grid-cols-2 gap-2.5">
          {(ud.getPaise > 0 || ud.givePaise > 0) && (
            <Link href="/personal/udhar" className="flex flex-col gap-1 rounded-[20px] bg-card p-4 ring-1 ring-border active:scale-[0.99] only:col-span-2">
              <span className="text-[0.9375rem] font-bold">{t("ph.tabs.udhar")}</span>
              {ud.getPaise > 0 && <span className="text-[13px] text-muted-foreground">{t("ph.home.willGet")} <Money paise={ud.getPaise} short className="block text-xl font-extrabold text-[#0e6b4a]" /></span>}
              {ud.givePaise > 0 && <span className="text-[13px] text-muted-foreground">{t("ph.home.willGive")} <Money paise={ud.givePaise} short className={cn("font-extrabold text-destructive", ud.getPaise > 0 ? "" : "block text-xl")} /></span>}
            </Link>
          )}
          {hhSoFar !== null && (
            <Link href="/personal/household" className="flex flex-col gap-1 rounded-[20px] bg-card p-4 ring-1 ring-border active:scale-[0.99] only:col-span-2">
              <span className="text-[0.9375rem] font-bold">{t("ph.tabs.household")}</span>
              <span className="text-[13px] text-muted-foreground">{t("ph.home.hhSub")}</span>
              <Money paise={hhSoFar} short className="text-xl font-extrabold" />
              <span className="text-[13px] text-muted-foreground">{t("ph.hh.soFar")}</span>
            </Link>
          )}
        </section>
      )}

      {/* the savings goal closest to done, or a nudge to start one */}
      {(() => {
        const goals = o.wallets.filter((w) => w.goal && !w.isArchived && !goalStatus(w, today).done).sort((a, b) => goalStatus(b, today).pct - goalStatus(a, today).pct);
        return goals.length > 0 ? (
          <section className="mb-4" aria-label={t("ph.goal.title")}>
            <SectionTitle action={<Link href="/personal/goals" className="text-sm font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.goal.title")}</SectionTitle>
            <Link href="/personal/goals" className="block rounded-2xl active:scale-[0.99]">
              <GoalCard w={goals[0]} book={book} today={today} compact />
            </Link>
          </section>
        ) : null;
      })()}

      {/* more tools, one tap away */}
      <nav aria-label={t("ph.tabs.tools")} className="mb-4 hidden grid-cols-3 gap-2 lg:grid">
        {[
          { href: "/personal/goals", icon: <PiggyBank />, label: t("ph.tabs.goals"), cls: "bg-violet-500/12 text-violet-700" },
          { href: "/personal/year", icon: <CalendarRange />, label: t("ph.tabs.year"), cls: "bg-indigo-500/12 text-indigo-700" },
          { href: "/personal/tools", icon: <Calculator />, label: t("ph.tabs.tools"), cls: "bg-sky-500/12 text-sky-700" },
        ].map((x) => (
          <Link key={x.href} href={x.href} className="flex flex-col items-center gap-1.5 rounded-[18px] bg-card px-2 py-3 text-center ring-1 ring-border active:scale-[0.98]">
            <span className={`flex size-10 items-center justify-center rounded-[13px] [&_svg]:size-5 ${x.cls}`}>{x.icon}</span>
            <span className="text-[13px] leading-tight font-semibold">{x.label}</span>
          </Link>
        ))}
      </nav>

      {occasion && (
        <section className="mb-4" aria-label={occasion.name}>
          <SectionTitle action={<Link href="/personal/occasions" className="text-sm font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.oc.title")}</SectionTitle>
          <OccasionCard o={occasion} book={s.book!} entries={s.entries} today={today} compact />
        </section>
      )}

      {nothingYet ? (
        <EmptyState icon={<NotebookPen />} title={t("ph.emptyTitle")} description={t("ph.emptyDesc")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* recent entries */}
          <Card className="lg:col-span-2">
            <SectionTitle action={<Link href="/personal/entries" className="text-sm font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.recent")}</SectionTitle>
            <div className="-mx-2 flex flex-col">
              {o.recent.slice(0, 6).map((e, i, all) => (
                <Fragment key={e._id}>
                  {e.date !== all[i - 1]?.date && <h3 className="px-2 pt-2 text-xs font-bold text-muted-foreground first:pt-0">{e.date === today ? t("pday.today") : e.date === yesterday ? t("pday.yesterday") : formatDate(e.date)}</h3>}
                  <EntryRow entry={e} book={book} />
                </Fragment>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle action={<Link href={`/personal/report?from=${o.month}-01&to=${isThisMonth ? today : monthRange(o.month).end}`} className="text-sm font-semibold text-primary hover:underline">{t("ph.seeAll")}</Link>}>{t("ph.spendingBy")}</SectionTitle>
            <CategoryBars rows={o.spending.slice(0, 5)} total={m.expensePaise} t={t} empty={t("ph.noSpending")} budgets />
          </Card>

          {(o.income.length > 0 || m.expensePaise > 0) && (
            <Card>
              {m.expensePaise > 0 && (
                <div className="mb-4">
                  <p className="mb-1 text-sm font-semibold text-muted-foreground">{t("ph.daily")}</p>
                  <DailyChart days={o.days} />
                </div>
              )}
              {o.income.length > 0 && (
                <>
                  <SectionTitle>{t("ph.incomeBy")}</SectionTitle>
                  <CategoryBars rows={o.income} total={m.incomePaise} t={t} empty={t("ph.noIncome")} />
                </>
              )}
            </Card>
          )}
        </div>
      )}

      <div className="mt-4 empty:hidden">{s.book!.isMain && !s.book!.settings.nudgeTime && !nothingYet && <NudgeControl time={null} card />}</div>

      {sync && !sync.enabled && sync.mandals.some((x) => x.supported) && (
        <Link href="/personal/wallets#mandal" className="mt-4 flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-border transition-colors hover:bg-muted/50">
          <IconChip tone="violet" size="sm">
            <Building2 />
          </IconChip>
          <span className="min-w-0 flex-1 text-[0.9375rem]">
            <b>{t("ph.mandal.nudgeTitle")}</b>
            <span className="block text-sm text-muted-foreground">{t("ph.mandal.nudgeDesc")}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
        </Link>
      )}

      {s.book!.isMain && s.book!.mandals && (
        <div className="mt-4">
          <MyMandalsCard snap={s.book!.mandals} walletTotalPaise={o.totalBalancePaise} udharNetPaise={ud.netPaise} t={t} />
        </div>
      )}
    </>
  );
}

/**
 * The small things noted again and again (tea, auto, milk), one tap each: adds the same entry for
 * today, with Undo. Nothing shows until something has been noted three times.
 */
function AddAgain({ entries, book, today }: { entries: RawEntry[]; book: Book; today: string }) {
  const t = useT();
  const items = useMemo(
    () => frequentEntries(entries, today, { wallets: new Set(book.wallets.filter((w) => !w.isArchived).map((w) => w._id)), categories: new Set(book.categories.filter((c) => !c.isArchived).map((c) => c._id)) }),
    [entries, book, today],
  );
  if (!items.length) return null;
  const add = (f: Frequent, name: string, amount: string) => {
    try {
      const id = addEntry({ type: "expense", amount: paiseToRupeeInput(f.last.amountPaise), date: today, walletId: f.last.walletId, toWalletId: null, categoryId: f.last.categoryId, note: f.last.note ?? undefined }, newIdempotencyKey("pe"));
      toast.success(t("go.added", { name, amount }), { action: { label: t("go.undo"), onClick: () => deleteEntry(id) } });
    } catch {
      toast.error(t("phOff.vWallet"));
    }
  };
  return (
    <section aria-label={t("go.again")} className="mb-3">
      <h2 className="mb-1.5 px-0.5 text-sm font-bold text-muted-foreground">{t("go.again")}</h2>
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {items.map((f) => {
          const category = book.categories.find((c) => c._id === f.last.categoryId) ?? null;
          const name = f.last.note?.trim() || categoryName(t, category);
          const amount = formatINR(f.last.amountPaise, { decimals: f.last.amountPaise % 100 !== 0 });
          return (
            <button key={f.key} type="button" onClick={() => add(f, name, amount)} aria-label={t("go.againX", { name, amount })} className="flex h-12 max-w-56 shrink-0 items-center gap-2 rounded-2xl bg-card pr-3 pl-2 ring-1 ring-border active:scale-[0.97] active:bg-muted">
              <IconChip tone={category?.tone ?? "slate"} size="sm">
                <CategoryIcon category={category} />
              </IconChip>
              <span className="truncate text-sm font-semibold">{name}</span>
              <span className="text-sm font-bold tabular-nums">{amount}</span>
              <Plus className="size-4 shrink-0 text-primary" strokeWidth={2.6} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

const noop = () => undefined;

/** "Say it": opens a new entry listening — "milk 120 cash" fills it in. Only where the phone can listen. */
function VoiceQuickAdd({ book }: { book: Book }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  // only asks whether this phone / browser can listen (the dialog does the listening)
  const { supported, englishOnly } = useVoice(lang, noop);
  if (!supported) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 items-center gap-3 rounded-2xl bg-white/12 px-3.5 py-2.5 text-left hover:bg-white/18 active:scale-[0.99]">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-primary">
          <Mic className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-[0.9375rem] font-bold">{t("ph.home.sayIt")}</span>
          <span className="block truncate text-[13px] text-white/80">{t(englishOnly ? "ph.home.sayItSubEn" : "ph.home.sayItSub")}</span>
        </span>
      </button>
      <NewEntryDialog book={book} type={open ? "expense" : null} onClose={() => setOpen(false)} defaults={{ listen: true }} />
    </>
  );
}
