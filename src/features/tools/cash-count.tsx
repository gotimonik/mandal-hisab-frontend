"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { apiMutate } from "@/lib/api-client";
import { CheckCircle2, Loader2, RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/native-select";
import { useMoney } from "@/components/app/currency";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { toPaise } from "@/features/opening-import/sheet";

const NOTES = [500, 200, 100, 50, 20, 10];

/**
 * Count the cash: how many of each note (and the coins together), added up and compared with
 * what the app says is in hand — any difference shows straight away.
 */
export function CashCount({ accounts, save }: { accounts: { _id: string; name: string; balancePaise: number }[]; /** keep the count for the month routine */ save?: { orgId: string; month?: string } }) {
  const t = useT();
  const money = useMoney();
  const [which, setWhich] = useState("all");
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [coins, setCoins] = useState("");
  const expected = which === "all" ? accounts.reduce((s, a) => s + a.balancePaise, 0) : (accounts.find((a) => a._id === which)?.balancePaise ?? 0);
  const counted = useMemo(() => NOTES.reduce((s, n) => s + (Math.max(0, Math.floor(Number(counts[n]) || 0)) * n * 100), 0) + (toPaise(coins) ?? 0), [counts, coins]);
  const diff = counted - expected;
  const touched = counted > 0;
  const router = useRouter();
  const [pending, start] = useTransition();
  const keep = () =>
    start(async () => {
      const r = await apiMutate({ path: `/orgs/${save!.orgId}/month-routine`, body: { month: save!.month, cashCountedPaise: counted } });
      if (!r.ok) return void toast.error(r.error);
      if (diff === 0) toast.success(t("routine.countSaved"));
      else toast.warning(t("routine.countSavedOff"));
      router.push(`/org/${save!.orgId}/month-close${save!.month ? `?month=${save!.month}` : ""}`);
    });

  return (
    <div className="flex flex-col gap-4">
      {accounts.length > 1 && (
        <NativeSelect aria-label={t("ccount.which")} value={which} onChange={(e) => setWhich(e.target.value)}>
          <option value="all">{t("ccount.allCash")}</option>
          {accounts.map((a) => (
            <option key={a._id} value={a._id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
      )}
      <section className="rounded-3xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">
        <ul className="flex flex-col gap-2">
          {NOTES.map((n) => {
            const c = Math.max(0, Math.floor(Number(counts[n]) || 0));
            return (
              <li key={n} className="grid grid-cols-[5rem_1fr_7rem] items-center gap-3">
                <span className="rounded-lg bg-emerald-500/10 px-2 py-1.5 text-center font-bold text-emerald-800 tabular-nums dark:text-emerald-200">₹{n}</span>
                <Input type="number" inputMode="numeric" min={0} aria-label={t("ccount.notesOf", { n })} placeholder="0" value={counts[n] ?? ""} onChange={(e) => setCounts((x) => ({ ...x, [n]: e.target.value }))} />
                <span className="text-right tabular-nums text-muted-foreground">{c ? money.fmt(c * n * 100) : "—"}</span>
              </li>
            );
          })}
          <li className="grid grid-cols-[5rem_1fr_7rem] items-center gap-3">
            <span className="rounded-lg bg-muted px-2 py-1.5 text-center text-sm font-semibold">{t("ccount.coins")}</span>
            <AmountInput aria-label={t("ccount.coinsTotal")} placeholder="0" value={coins} onChange={(e) => setCoins(e.target.value)} />
            <span />
          </li>
        </ul>
        <div className="mt-3 flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCounts({});
              setCoins("");
            }}
          >
            <RotateCcw /> {t("ccount.clear")}
          </Button>
        </div>
      </section>

      <section className={cn("rounded-3xl p-5 ring-1", !touched ? "bg-muted/40 ring-foreground/[0.06]" : diff === 0 ? "bg-emerald-500/10 ring-emerald-500/25" : "bg-rose-500/8 ring-rose-500/25")}>
        <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">{t("ccount.counted")}</dt>
          <dd className="text-right text-lg font-bold tabular-nums">{money.fmt(counted)}</dd>
          <dt className="text-muted-foreground">{t("ccount.inApp")}</dt>
          <dd className="text-right tabular-nums">{money.fmt(expected)}</dd>
        </dl>
        {touched && (
          <p className={cn("mt-3 flex items-start gap-2 font-semibold", diff === 0 ? "text-emerald-800 dark:text-emerald-200" : "text-rose-700 dark:text-rose-300")}>
            {diff === 0 ? <CheckCircle2 className="mt-0.5 size-5 shrink-0" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0" />}
            {diff === 0 ? t("ccount.matches") : diff > 0 ? t("ccount.more", { amount: money.fmt(diff) }) : t("ccount.less", { amount: money.fmt(-diff) })}
          </p>
        )}
        {touched && diff !== 0 && <p className="mt-1 text-xs text-muted-foreground">{t("ccount.hint")}</p>}
        {save && which === "all" && touched && (
          <Button type="button" size="lg" onClick={keep} disabled={pending} className="mt-4 w-full">
            {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {t("routine.saveCount")}
          </Button>
        )}
      </section>
    </div>
  );
}
