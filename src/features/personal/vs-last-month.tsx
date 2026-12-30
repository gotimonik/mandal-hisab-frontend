"use client";

import { useMemo } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { monthRange, spentAgainstLastMonth, type RawEntry } from "./offline/model";

/** "₹1,200 less than last month by this day". Nothing when the month before has no spending to compare with. */
export function VsLastMonth({ entries, month, today, className }: { entries: RawEntry[]; month: string; today: string; className?: string }) {
  const t = useT();
  const now = month === today.slice(0, 7);
  const { nowPaise, beforePaise } = useMemo(() => spentAgainstLastMonth(entries, `${month}-01`, now ? today : monthRange(month).end), [entries, month, now, today]);
  if (!beforePaise) return null;
  const diff = Math.round((nowPaise - beforePaise) / 100) * 100;
  const words = { amount: formatINR(Math.abs(diff), { decimals: false }) };
  const Icon = diff > 0 ? TrendingUp : TrendingDown;
  return (
    <p className={cn("flex items-center gap-1.5 text-[13px] font-medium", diff > 0 ? "text-warning-ink" : "text-success", className)}>
      <Icon className="size-4 shrink-0" />
      {diff === 0 ? t(now ? "pday.samePace" : "ph.card.sameAsLast") : t(now ? (diff > 0 ? "pday.moreThan" : "pday.lessThan") : diff > 0 ? "pday.moreFull" : "pday.lessFull", words)}
    </p>
  );
}
