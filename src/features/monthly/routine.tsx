import Link from "next/link";
import type { ReactNode } from "react";
import { BellRing, Check, ChevronRight, ClipboardCheck, Clock, HandCoins, Lock, Send, Wallet } from "lucide-react";
import { api } from "@/lib/server/api";
import type { MonthRoutine, RoutineKey } from "@/lib/types";
import type { MoneyFmt } from "@/lib/currency";
import { formatDayOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { monthName, type Lang, type T } from "@/i18n/core";

/** null: this server doesn't have it yet, or the person may not see it */
export const getRoutine = (orgId: string, month?: string) => api<MonthRoutine>(`/orgs/${orgId}/month-routine${month ? `?month=${month}` : ""}`).catch(() => null);

const ICON: Record<RoutineKey, ReactNode> = { collect: <HandCoins />, remind: <BellRing />, verify: <ClipboardCheck />, cash: <Wallet />, summary: <Send />, close: <Lock /> };

/** What a step says now, in one line and one more. */
export function stepText(key: RoutineKey, r: MonthRoutine, x: { t: T; lang: Lang; money: MoneyFmt }): { title: string; sub?: string; warn?: boolean } {
  const { t, money } = x;
  const month = monthName(x.lang, r.month);
  const state = r.steps.find((s) => s.key === key)!.state;
  const later = state === "later" ? t("routine.afterEnd") : undefined;
  switch (key) {
    case "collect":
      return r.collect.leftMembers === 0 ? { title: t("routine.everyone") } : { title: t("routine.paidOf", { a: r.collect.paid, b: r.collect.asked }), sub: t("routine.leftFrom", { amount: money.short(r.collect.leftPaise), n: r.collect.leftMembers }) };
    case "remind":
      if (r.collect.leftMembers === 0 || (state === "done" && !r.remind.lastAt)) return { title: t("routine.remindNone") };
      if (state === "done") return { title: t("routine.remindDone", { date: formatDayOf(r.remind.lastAt!) }) };
      return { title: t("routine.remindN", { n: r.remind.toRemind }), sub: state === "later" ? t("routine.remindLater", { n: 3 }) : r.remind.names.join(", ") + (r.remind.toRemind > r.remind.names.length ? " …" : "") };
    case "verify":
      return r.close.toVerify > 0 ? { title: t("routine.verifyN", { n: r.close.toVerify }), sub: t("routine.verifySub") } : { title: t("routine.verifyNone") };
    case "cash": {
      const c = r.cash!;
      const n = c.counted;
      const on = n ? t("routine.cashOn", { date: formatDayOf(n.at), name: n.byName }) : undefined;
      if (state === "done" && n) return { title: t("routine.cashOk", { amount: money.short(n.countedPaise) }), sub: on };
      const diff = n && c.fresh ? n.countedPaise - n.bookPaise : 0;
      if (diff !== 0) return { title: t("routine.cash"), sub: t(diff < 0 ? "routine.cashShort" : "routine.cashExtra", { amount: money.fmt(Math.abs(diff)) }), warn: true };
      return { title: t("routine.cash"), sub: n && !c.fresh && !r.ended ? t("routine.cashMoved") : t("routine.cashBook", { amount: money.short(c.bookPaise) }) };
    }
    case "summary":
      return state === "done" && r.summaryAt ? { title: t("routine.summaryOn", { date: formatDayOf(r.summaryAt) }) } : { title: t("routine.summary"), sub: later ?? t("routine.summarySub") };
    case "close":
      return state === "done" ? { title: t("routine.closed", { month }) } : { title: t("routine.close", { month }), sub: later ?? t("routine.closeSub") };
  }
}

/** Where a step is done (the summary and the close are done on the routine's own page). */
export function stepHref(key: RoutineKey, r: MonthRoutine, orgId: string): string | null {
  const base = `/org/${orgId}`;
  if (key === "collect") return r.month === r.current ? `${base}/collect` : `${base}/monthly?month=${r.month}&show=due`;
  if (key === "remind") return `${base}/members/collect?month=${r.current}&wa1=1`;
  // only upad payments are waiting: they are answered on the Upad page
  if (key === "verify") return r.close.toVerify > 0 && r.close.toVerify === r.close.toVerifyUpad ? `${base}/fund-loans` : `${base}/collections?status=pending`;
  if (key === "cash") return `${base}/tools/cash-count?month=${r.month}`;
  return null;
}

/** One step: its state, what it says, and an arrow when it opens something. */
export function StepBody({ step, r, next, text, opens }: { step: MonthRoutine["steps"][number]; r: MonthRoutine; next: boolean; text: ReturnType<typeof stepText>; opens: boolean }) {
  return (
    <span className="flex min-h-[4.25rem] items-center gap-3 px-3.5 py-3 text-left">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5",
          step.state === "done" ? "bg-emerald-600 text-white" : next ? "bg-primary text-primary-foreground" : text.warn ? "bg-rose-500/12 text-destructive" : step.state === "later" ? "bg-muted text-muted-foreground" : "bg-secondary text-primary",
        )}
      >
        {step.state === "done" ? <Check strokeWidth={3} /> : step.state === "later" ? <Clock /> : ICON[step.key]}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[0.9375rem] leading-snug", step.state === "later" ? "font-medium text-muted-foreground" : "font-semibold")}>{text.title}</span>
        {text.sub && <span className={cn("block text-[13px] leading-snug", text.warn ? "font-medium text-destructive" : "text-muted-foreground")}>{text.sub}</span>}
        {step.key === "collect" && step.state !== "done" && r.collect.asked > 0 && (
          <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(r.collect.paid / r.collect.asked) * 100}%` }} />
          </span>
        )}
      </span>
      {opens && <ChevronRight className="size-5 shrink-0 text-muted-foreground" />}
    </span>
  );
}

/** Home: how far the month is, and the one thing to do next. Nothing when there is nothing to do now. */
export async function RoutineCard({ orgId, money }: { orgId: string; money: MoneyFmt }) {
  const [r, { t, lang }] = await Promise.all([getRoutine(orgId), getT()]);
  if (!r || r.empty || !r.next) return null;
  const done = r.steps.filter((s) => s.state === "done").length;
  const text = stepText(r.next, r, { t, lang, money });
  const R = 17;
  const round = 2 * Math.PI * R;
  return (
    <Link href={`/org/${orgId}/month-close?month=${r.month}`} className="mt-4 flex items-center gap-3.5 rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06] active:bg-muted">
      <span className="relative flex size-12 shrink-0 items-center justify-center" role="img" aria-label={t("routine.progress", { a: done, b: r.steps.length })}>
        <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="20" cy="20" r={R} fill="none" strokeWidth="4" className="stroke-muted" />
          {done > 0 && <circle cx="20" cy="20" r={R} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-emerald-500" strokeDasharray={`${(done / r.steps.length) * round} ${round}`} />}
        </svg>
        <b className="text-[13px] tabular-nums">
          {done}/{r.steps.length}
        </b>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted-foreground">{t("routine.card", { month: monthName(lang, r.month) })}</span>
        <span className="block text-[0.9375rem] leading-snug font-bold">{text.title}</span>
        {text.sub && <span className={cn("block truncate text-[13px]", text.warn ? "text-destructive" : "text-muted-foreground")}>{text.sub}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
