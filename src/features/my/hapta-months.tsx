import { CalendarClock, Check, ChevronDown, CircleAlert } from "lucide-react";
import type { ScheduleItem } from "@/features/schemes/member-progress";
import type { MoneyFmt } from "@/lib/currency";
import type { T } from "@/i18n/core";
import type { Tone } from "@/lib/tones";
import { IconChip } from "@/components/app/bits";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Rows } from "./frame";

const LOOK: Record<ScheduleItem["status"], { tone: Tone; text: string }> = {
  paid: { tone: "emerald", text: "text-success" },
  partially_paid: { tone: "amber", text: "text-warning-ink" },
  overdue: { tone: "rose", text: "text-destructive" },
  due: { tone: "amber", text: "text-warning-ink" },
  upcoming: { tone: "slate", text: "text-muted-foreground" },
};

function Month({ x, t, money }: { x: ScheduleItem; t: T; money: MoneyFmt }) {
  const l = LOOK[x.status];
  return (
    <li className="flex items-center gap-3 px-3.5 py-3">
      <IconChip tone={l.tone} size="sm">
        {x.status === "paid" ? <Check /> : x.status === "overdue" ? <CircleAlert /> : <CalendarClock />}
      </IconChip>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold">{x.periodLabel}</span>
        <span className="block text-xs text-muted-foreground">{t("mine.due", { date: formatDate(x.dueDate) })}</span>
      </span>
      <span className="text-right">
        <span className="block font-bold tabular-nums">{money.short(x.amountPaise)}</span>
        <span className={cn("block text-xs font-semibold first-letter:uppercase", l.text)}>{x.paidPaise > 0 && x.paidPaise < x.amountPaise ? t("mine.paidPart", { a: money.short(x.paidPaise), b: money.short(x.amountPaise) }) : t(`status.${x.status}`)}</span>
      </span>
    </li>
  );
}

/** Every month of the member's hapta, the latest first; months still to come wait behind one tap. */
export function HaptaMonths({ schedule, t, money }: { schedule: ScheduleItem[]; t: T; money: MoneyFmt }) {
  const coming = schedule.filter((x) => x.status === "upcoming" && x.paidPaise === 0);
  const rest = schedule.filter((x) => !coming.includes(x)).reverse();
  return (
    <div className="flex flex-col gap-2.5">
      {coming.length > 0 && (
        <Rows>
          <Month x={coming[0]} t={t} money={money} />
          {coming.length > 1 && (
            <li>
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 text-sm font-semibold text-primary active:bg-muted [&::-webkit-details-marker]:hidden">
                  {t("mine.coming", { n: coming.length - 1 })} <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                </summary>
                <ul className="divide-y border-t">
                  {coming.slice(1).map((x) => (
                    <Month key={x.sequence} x={x} t={t} money={money} />
                  ))}
                </ul>
              </details>
            </li>
          )}
        </Rows>
      )}
      {rest.length > 0 && (
        <Rows>
          {rest.map((x) => (
            <Month key={x.sequence} x={x} t={t} money={money} />
          ))}
        </Rows>
      )}
    </div>
  );
}
