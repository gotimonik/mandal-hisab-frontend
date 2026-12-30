import { CalendarClock, CheckCircle2, CircleHelp } from "lucide-react";
import type { QueuePlace } from "@/lib/types";
import type { T } from "@/i18n/core";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "Enough money now" · "Ready about 20 Jan 2027" · "No date yet" */
export function ReadyChip({ q, t, className }: { q: QueuePlace; t: T; className?: string }) {
  const Icon = q.readyNow ? CheckCircle2 : q.readyOn ? CalendarClock : CircleHelp;
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", q.readyNow ? "bg-emerald-500/12 text-emerald-800" : q.readyOn ? "bg-sky-500/12 text-sky-800" : "bg-muted text-muted-foreground", className)}>
      <Icon className="size-3.5 shrink-0" />
      {q.readyNow ? t("uq.readyNow") : q.readyOn ? t("uq.readyOn", { date: formatDate(q.readyOn) }) : t("uq.noDate")}
    </span>
  );
}
