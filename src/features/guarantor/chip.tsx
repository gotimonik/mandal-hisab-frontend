import { Check, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { T } from "@/i18n/core";
import type { GuarantorAsk } from "@/lib/types";

/** "Guarantor: Bina · agreed" */
export function GuarantorChip({ g, t }: { g: GuarantorAsk; t: T }) {
  const look = {
    agreed: { cls: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200", icon: <Check />, text: t("guar.agreed", { name: g.name }) },
    asked: { cls: "bg-amber-500/12 text-warning-ink", icon: <Clock />, text: t("guar.asked", { name: g.name }) },
    declined: { cls: "bg-rose-500/10 text-rose-800 dark:text-rose-200", icon: <X />, text: t("guar.declined", { name: g.name }) },
  }[g.status];
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0", look.cls)}>
      {look.icon} <span className="min-w-0 break-words">{look.text}</span>
    </span>
  );
}
