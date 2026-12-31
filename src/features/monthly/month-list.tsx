"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { MonthRow } from "@/lib/types";
import { Money } from "@/components/app/money";
import { MemberAvatar } from "@/components/app/bits";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CollectDialog } from "./collect-dialog";
import { CollectDuesDialog } from "@/features/members/collect-dues-dialog";
import { useLang, useT } from "@/i18n/client";
import { monthName } from "@/i18n/core";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { formatDate as fmtDate } from "@/lib/format";
import { useMoney } from "@/components/app/currency";
import { memberReminder, type ReminderRow } from "@/lib/reminder-text";

type Filter = "" | "due" | "paid" | "earlier";

/** what the member still owes from the months before the one shown */
const earlierOf = (r: MonthRow) => (r.earlier?.haptaPaise ?? 0) + (r.earlier?.interestPaise ?? 0);

const receiptOf = (r: MonthRow) => r.payments.at(-1)?.receiptId;

/** "×3" — this member pays 3 haptas a month */
export function SharesChip({ n, className }: { n: number; className?: string }) {
  const t = useT();
  return (
    <span title={t("monthly.haptasX", { n })} aria-label={t("mdash.haptasN", { n })} className={cn("shrink-0 rounded-md bg-violet-500/12 px-1.5 py-0.5 text-[11px] font-bold text-violet-700 tabular-nums dark:text-violet-300", className)}>
      ×{n}
    </span>
  );
}

/** ‹ October 2026 › — tapping the month opens the phone's month picker. */
export function MonthSwitcher({ month, label, base, prev, next }: { month: string; label: string; base: string; prev: string; next: string }) {
  const router = useRouter();
  const t = useT();
  return (
    <div className="flex items-center gap-1 rounded-2xl bg-card p-1 shadow-card ring-1 ring-foreground/[0.06]">
      <Link href={`${base}?month=${prev}`} aria-label={t("monthly.prevMonth")} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-xl")}>
        <ChevronLeft />
      </Link>
      <label className="relative flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-[0.9375rem] font-bold hover:bg-muted">
        <CalendarDays className="size-4 text-primary" />
        {label}
        <input
          type="month"
          aria-label={t("monthly.month")}
          defaultValue={month}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => e.target.value && router.push(`${base}?month=${e.target.value}`)}
        />
      </label>
      <Link href={`${base}?month=${next}`} aria-label={t("monthly.nextMonth")} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-xl")}>
        <ChevronRight />
      </Link>
    </div>
  );
}

/**
 * Who has paid this month. Search and the All / Due / Paid / Earlier pending chips filter instantly
 * on the phone; each unpaid row has one big "Collect" button showing the amount. A member who
 * still owes hapta or upad interest from earlier months has it shown on their row, and — for this
 * month or a past one (`collectAll`) — the Collect button takes everything they owe in one go.
 */
export function MonthList({
  orgId,
  rows,
  period,
  canCollect,
  initialFilter,
  collectAll = false,
  mandalName,
  reminders,
}: {
  orgId: string;
  rows: MonthRow[];
  period: string;
  canCollect: boolean;
  initialFilter: string;
  collectAll?: boolean;
  mandalName?: string;
  /** what each member has to pay now (the collection sheet for this month), for the WhatsApp reminder */
  reminders?: { month: string; haptaDueDay: number | null; upadDueDay: number; rows: ReminderRow[] };
}) {
  const money = useMoney();
  const lang = useLang();
  const [filter, setFilter] = useState<Filter>(initialFilter === "due" || initialFilter === "paid" || initialFilter === "earlier" ? initialFilter : "");
  const [q, setQ] = useState("");
  const t = useT();
  const remindRows = useMemo(() => new Map((reminders?.rows ?? []).map((r) => [r.memberId, r])), [reminders]);
  const counts = useMemo(() => ({ all: rows.length, due: rows.filter((r) => r.outstandingPaise > 0).length, paid: rows.filter((r) => r.status === "paid").length, earlier: rows.filter((r) => earlierOf(r) > 0).length }), [rows]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (filter === "due" ? r.outstandingPaise > 0 : filter === "paid" ? r.status === "paid" : filter === "earlier" ? earlierOf(r) > 0 : true))
      .filter((r) => !needle || `${r.member?.name ?? ""} ${r.member?.membershipNumber ?? ""} ${r.member?.phone ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.outstandingPaise > 0 || earlierOf(b) > 0) - Number(a.outstandingPaise > 0 || earlierOf(a) > 0));
  }, [rows, filter, q]);

  const chip = (k: Filter, l: string, n: number) => (
    <button
      key={k}
      type="button"
      onClick={() => setFilter(k)}
      aria-pressed={filter === k}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
        filter === k ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30" : "bg-card text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground",
      )}
    >
      {l}
      <span className={cn("rounded-full px-1.5 text-xs tabular-nums", filter === k ? "bg-white/20" : "bg-muted")}>{n}</span>
    </button>
  );

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("monthly.searchPh")} aria-label={t("monthly.searchMembers")} className="pr-9 pl-9" />
          {q && (
            <button type="button" aria-label={t("common.clearSearch")} onClick={() => setQ("")} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-muted">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {chip("", t("monthly.chipAll"), counts.all)}
          {chip("due", t("monthly.chipToCollect"), counts.due)}
          {chip("paid", t("monthly.chipPaid"), counts.paid)}
          {counts.earlier > 0 && chip("earlier", t("monthly.chipEarlier"), counts.earlier)}
        </div>
      </div>

      {shown.length === 0 ? (
        rows.length === 0 ? (
          <EmptyState icon={<CalendarDays />} title={t("monthly.noneThisMonth")} description={t("monthly.noneThisMonthDesc")} />
        ) : filter === "due" && !q ? (
          <EmptyState icon={<CheckCircle2 />} title={t("monthly.everyonePaid")} description={t("monthly.everyonePaidDesc", { month: period })} />
        ) : (
          <EmptyState icon={<Search />} title={t("monthly.nobody")} description={t("monthly.nobodyDesc")} />
        )
      ) : (
        <ul className="flex flex-col gap-2 md:gap-0 md:divide-y md:overflow-hidden md:rounded-2xl md:bg-card md:shadow-card md:ring-1 md:ring-foreground/[0.06]">
          {shown.map((r) => {
            const name = r.member?.name ?? "—";
            const due = r.outstandingPaise > 0;
            const receipt = receiptOf(r);
            const earlier = earlierOf(r);
            const months = (r.earlier?.haptaMonths ?? []).map((m) => monthName(lang, m, "short")).join(", ");
            const owed = (r.state === "active" ? r.outstandingPaise : 0) + earlier;
            // the reminder, typed out for WhatsApp: what's due this month and from before
            const sheetRow = remindRows.get(r.memberId);
            const remind =
              canCollect && reminders && sheetRow
                ? sheetRow.totalPaise > 0
                  ? memberReminder(sheetRow, { t, lang, money, mandal: mandalName ?? "", month: reminders.month, haptaDueDay: reminders.haptaDueDay, upadDueDay: reminders.upadDueDay })
                  : null
                : canCollect && owed > 0
                ? t("wa.remindText", {
                    name,
                    mandal: mandalName ?? "",
                    amount: money.fmt(owed),
                    date: fmtDate(r.dueDate),
                    details: [
                      r.outstandingPaise > 0 && t("wa.hapta", { month: period, amount: money.fmt(r.outstandingPaise) }),
                      (r.earlier?.haptaPaise ?? 0) > 0 && t("wa.earlierHapta", { amount: money.fmt(r.earlier!.haptaPaise) }),
                      (r.earlier?.interestPaise ?? 0) > 0 && t("wa.earlierInterest", { amount: money.fmt(r.earlier!.interestPaise) }),
                    ]
                      .filter(Boolean)
                      .join("\n"),
                  })
                : null;
            // a row with buttons puts them on their own line on phones, so the name keeps the full width
            const collects = canCollect && ((collectAll && earlier > 0) || (r.state === "active" && due));
            const stack = collects || !!remind;
            return (
              <li key={r.installmentId} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06] md:rounded-none md:px-4 md:shadow-none md:ring-0", !due && "bg-card/70")}>
                <MemberAvatar name={name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link href={`/org/${orgId}/members/${r.memberId}`} className="-my-2 truncate py-2 font-semibold hover:underline">
                      {name}
                    </Link>
                    {(r.shares ?? 1) > 1 && <SharesChip n={r.shares!} />}
                    <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{r.member?.membershipNumber}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {/* phones: the green receipt button already says it is paid */}
                    <span className={cn("contents", r.status === "paid" && receiptOf(r) && "max-sm:hidden")}>
                      <StatusBadge status={r.status} />
                    </span>
                    {r.collectedPaise > 0 && due && (
                      <span>
                        {t("monthly.paidOf", { a: money.fmt(r.collectedPaise), b: money.fmt(r.expectedPaise) })}
                      </span>
                    )}
                    {r.lastPaymentDate && !due && !earlier && (
                      <span className="truncate">
                        {formatDate(r.lastPaymentDate)}
                        {r.recordedBy.length ? ` · ${r.recordedBy.join(", ")}` : ""}
                      </span>
                    )}
                  </div>
                  {earlier > 0 && (
                    <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                      {t("monthly.rowEarlier")}{" "}
                      {[
                        r.earlier!.haptaPaise > 0 && t("monthly.rowEarlierHapta", { amount: money.fmt(r.earlier!.haptaPaise), months }),
                        r.earlier!.interestPaise > 0 && t("monthly.rowEarlierInterest", { amount: money.fmt(r.earlier!.interestPaise) }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <div className={cn("flex shrink-0 items-center gap-1.5", stack && "w-full justify-between border-t border-foreground/[0.06] pt-2 sm:w-auto sm:justify-end sm:border-0 sm:pt-0")}>
                  {remind ? <WhatsAppButton phone={r.member?.phone} text={remind} label={t("wa.remind")} iconOnly variant="ghost" /> : stack && <span aria-hidden />}
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {canCollect && collectAll && earlier > 0 ? (
                    <CollectDuesDialog memberId={r.memberId} memberName={name} duePaise={earlier + (r.state === "active" ? r.outstandingPaise : 0)} />
                  ) : canCollect && r.state === "active" && due ? (
                    <CollectDialog installmentId={r.installmentId} memberName={name} period={period} outstandingPaise={r.outstandingPaise} size="sm" showAmount />
                  ) : due ? (
                    <Money paise={r.outstandingPaise} className="font-bold text-destructive" />
                  ) : receipt ? (
                    <Link href={`/org/${orgId}/receipts/${receipt}`} className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300">
                      <CheckCircle2 className="size-3.5" /> {t("common.receipt")}
                    </Link>
                  ) : (
                    <Money paise={r.collectedPaise} className="text-sm text-muted-foreground" />
                  )}
                </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
