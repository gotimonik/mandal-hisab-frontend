"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";

/** The API's code for "this looks like a payment that is already recorded": ask, then send confirmDuplicate. */
export const isRepeat = (r: { ok: boolean; code?: string }) => !r.ok && r.code === "DUPLICATE_SUSPECTED";

/** "Already recorded: ₹500 … entered by Monik": go back, or say it really is a second payment. */
export function DuplicateNotice({ message, pending, onBack, onConfirm }: { message: string; pending?: boolean; onBack: () => void; onConfirm: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-col gap-2.5 rounded-2xl bg-amber-500/12 p-3 text-sm text-amber-950 ring-1 ring-amber-500/40 dark:text-amber-100">
      <p className="flex gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0">{message}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={onBack} disabled={pending}>
          {t("collect.goBack")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onConfirm} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} {t("collect.recordSecond")}
        </Button>
      </div>
    </div>
  );
}
