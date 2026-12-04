"use client";

import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { NativeSelect } from "@/components/app/native-select";

/** The collection sheet's month: a dropdown that opens the sheet for the month picked. */
export function CollectMonthSelect({ base, month, options, label }: { base: string; month: string; options: { value: string; label: string }[]; label: string }) {
  const router = useRouter();
  return (
    <label className="no-print mb-4 flex items-center gap-2.5 print:hidden">
      <CalendarDays aria-hidden className="size-4 shrink-0 text-primary" />
      <span className="shrink-0 text-sm font-medium">{label}</span>
      <NativeSelect value={month} onChange={(e) => router.push(`${base}?month=${e.target.value}`)} className="w-auto min-w-48 font-medium">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
