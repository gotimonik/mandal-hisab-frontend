"use client";

import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Input } from "@/components/ui/input";

/** The day sheet's date: picking a day opens that day's sheet. */
export function DayPicker({ base, date, max, label }: { base: string; date: string; max: string; label: string }) {
  const router = useRouter();
  return (
    <label className="no-print mb-4 flex items-center gap-2.5 print:hidden">
      <CalendarDays aria-hidden className="size-4 shrink-0 text-primary" />
      <span className="shrink-0 text-sm font-medium">{label}</span>
      <Input type="date" value={date} max={max} onChange={(e) => e.target.value && router.push(`${base}?date=${e.target.value}`)} className="w-auto font-medium" />
    </label>
  );
}
