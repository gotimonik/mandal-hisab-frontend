"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { MemberAvatar } from "@/components/app/bits";
import { useMoney } from "@/components/app/currency";
import { useT } from "@/i18n/client";
import type { MemberDues } from "@/lib/types";
import { cn } from "@/lib/utils";

type Filter = "all" | "pending" | "paid";

/** Member by member: pending from before, due, paid, old pending collected, and what was left. Whoever owes most comes first. */
export function DuesList({ orgId, rows, current }: { orgId: string; rows: MemberDues[]; /** the month still running: what is left is "pending now" */ current: boolean }) {
  const t = useT();
  const money = useMoney();
  const [filter, setFilter] = useState<Filter>("all");
  const pending = rows.filter((r) => r.pendingAtEndPaise > 0).length;
  const counts: Record<Filter, number> = { all: rows.length, pending, paid: rows.length - pending };
  const shown = useMemo(
    () => rows.filter((r) => filter === "all" || (filter === "pending" ? r.pendingAtEndPaise > 0 : r.pendingAtEndPaise === 0)).sort((a, b) => b.pendingAtEndPaise - a.pendingAtEndPaise),
    [rows, filter],
  );
  const chips: [Filter, string][] = [
    ["all", t("mreport.fAll")],
    ["pending", t("mreport.fPending")],
    ["paid", t("mreport.fPaid")],
  ];
  return (
    <>
      <div className="no-print mb-2.5 flex gap-2">
        {chips.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={cn("flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold", filter === k ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-foreground/10")}
          >
            {label} <span className={cn("rounded-full px-1.5 text-xs tabular-nums", filter === k ? "bg-white/20" : "bg-muted")}>{counts[k]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">{t("mreport.nobodyHere")}</p>}
      <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
        {shown.map((r) => {
          const parts: [string, number, string?][] = [
            [t("mreport.pBefore"), r.pendingBeforePaise],
            [t("mreport.pDue"), r.duePaise],
            [t("mreport.pPaid"), r.paidForMonthPaise, "text-success"],
            [t("mreport.pOld"), r.oldCollectedPaise, "text-success"],
            [t("mreport.pAdvance"), r.advancePaise, "text-success"],
          ];
          const later = r.pendingAtEndPaise - r.pendingNowPaise;
          return (
            <li key={r.memberId} className="px-3.5 py-3 print:break-inside-avoid">
              <Link href={`/org/${orgId}/members/${r.memberId}`} className="flex items-center gap-3">
                <MemberAvatar name={r.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block text-xs text-muted-foreground">{r.membershipNumber}</span>
                </span>
                {r.pendingAtEndPaise > 0 ? (
                  <span className="shrink-0 text-right">
                    <span className="block text-[11px] text-muted-foreground">{t(current ? "mreport.pEndNow" : "mreport.pEnd")}</span>
                    <span className="block font-bold text-destructive tabular-nums">{money.short(r.pendingAtEndPaise)}</span>
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="size-3.5" /> {t("mreport.allClear")}
                  </span>
                )}
              </Link>
              <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 pl-11 text-xs">
                {parts
                  .filter(([, v]) => v > 0)
                  .map(([k, v, look]) => (
                    <div key={k} className="flex gap-1">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className={cn("font-semibold tabular-nums", look)}>{money.short(v)}</dd>
                    </div>
                  ))}
              </dl>
              {!current && later > 0 && (
                <p className="mt-1 pl-11 text-xs text-muted-foreground">{r.pendingNowPaise > 0 ? t("mreport.laterPaid", { amount: money.short(later), now: money.short(r.pendingNowPaise) }) : t("mreport.laterAll")}</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
