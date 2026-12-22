"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useMoney } from "@/components/app/currency";
import { useT } from "@/i18n/client";
import { roundOff } from "@/lib/round-off";

/**
 * "Collect ₹1,050 and waive ₹2.80": shown when the interest due isn't a round amount. Always the
 * person's own choice: typing 1050 without ticking it is a part payment, and the rest stays due.
 */
export function WaiveCheck({ duePaise, checked, onChange }: { duePaise: number; checked: boolean; /** ticked or not, and the interest to collect for it */ onChange: (checked: boolean, collectPaise: number) => void }) {
  const t = useT();
  const money = useMoney();
  const r = roundOff(duePaise);
  if (!r) return null;
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl bg-sky-500/10 px-3 py-2.5 text-sm ring-1 ring-sky-500/20">
      <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(c) => onChange(!!c, c ? r.collectPaise : duePaise)} />
      <span className="min-w-0">
        <b className="block">{t("upad.waiveRound", { waive: money.fmt(r.waivePaise), collect: money.fmt(r.collectPaise) })}</b>
        <span className="block text-xs text-muted-foreground">{checked ? t("upad.waiveOn") : t("upad.waiveHint", { due: money.fmt(duePaise) })}</span>
      </span>
    </label>
  );
}
