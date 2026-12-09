"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { useMoney } from "@/components/app/currency";
import { useT } from "@/i18n/client";
import { toPaise } from "@/features/opening-import/sheet";

/** monthly interest on a balance, rounded to the paisa (as the Mandal works it out) */
const interestOn = (balancePaise: number, ratePct: number) => Math.round((balancePaise * ratePct) / 100);

/**
 * The months of an upad: with fixed installments, each month's installment (a whole rupee amount,
 * the last one what's left) and that month's interest on what was still owed; without, just the
 * interest each month until it's returned.
 */
export function upadPlan(amountPaise: number, ratePct: number, months: number) {
  const rows: { month: number; installmentPaise: number; interestPaise: number; leftPaise: number }[] = [];
  if (months <= 0 || amountPaise <= 0) return rows;
  const inst = Math.ceil(amountPaise / months / 100) * 100;
  let left = amountPaise;
  for (let k = 1; k <= months && left > 0; k++) {
    const interest = interestOn(left, ratePct);
    const pay = k === months ? left : Math.min(inst, left);
    left -= pay;
    rows.push({ month: k, installmentPaise: pay, interestPaise: interest, leftPaise: left });
  }
  return rows;
}

/** "If I take ₹50,000, how much a month?" — for members deciding, and admins explaining. */
export function UpadCalculator({ defaultRate, defaultMonths }: { defaultRate: string; defaultMonths: number }) {
  const t = useT();
  const money = useMoney();
  const [amount, setAmount] = useState("50000");
  const [rate, setRate] = useState(defaultRate);
  const [months, setMonths] = useState(String(defaultMonths));
  const a = toPaise(amount) ?? 0;
  const r = Number(rate);
  const n = Number(months);
  const ok = a > 0 && Number.isFinite(r) && r >= 0 && r <= 100;
  const plan = useMemo(() => (ok ? upadPlan(a, r, n) : []), [ok, a, r, n]);
  const totalInterest = plan.reduce((s, x) => s + x.interestPaise, 0);

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-1 gap-3 rounded-3xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06] sm:grid-cols-3">
        <Field label={t("ucalc.amount")} htmlFor="uc-amount">
          <Input id="uc-amount" inputMode="decimal" autoComplete="off" className="tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={t("ucalc.rate")} htmlFor="uc-rate">
          <Input id="uc-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Field label={t("ucalc.returnIn")} htmlFor="uc-months">
          <NativeSelect id="uc-months" value={months} onChange={(e) => setMonths(e.target.value)}>
            <option value="0">{t("ucalc.anyTime")}</option>
            {[3, 6, 10, 12, 18, 24, 36].map((m) => (
              <option key={m} value={m}>
                {t("ucalc.nMonths", { n: m })}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </section>

      {ok && (
        <section className="bg-hero-warm rounded-3xl p-5 text-white shadow-lg shadow-orange-500/20">
          <p className="text-sm text-white/85">{t("ucalc.interestFirst")}</p>
          <p className="text-3xl font-extrabold tabular-nums">{money.fmt(interestOn(a, r))}</p>
          {n > 0 && plan.length > 0 ? (
            <p className="mt-1 text-sm text-white/90">
              {t("ucalc.firstMonth", { inst: money.fmt(plan[0].installmentPaise), interest: money.fmt(plan[0].interestPaise), total: money.fmt(plan[0].installmentPaise + plan[0].interestPaise) })}
              <br />
              {t("ucalc.totalInterest", { amount: money.fmt(totalInterest), n })}
            </p>
          ) : (
            <p className="mt-1 text-sm text-white/90">{t("ucalc.anyTimeNote")}</p>
          )}
        </section>
      )}

      {ok && plan.length > 0 && (
        <section className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">{t("ucalc.month")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("ucalc.installment")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("ucalc.interest")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("ucalc.toPay")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("ucalc.left")}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {plan.map((x) => (
                <tr key={x.month} className="border-t">
                  <td className="px-3 py-2">{x.month}</td>
                  <td className="px-3 py-2 text-right">{money.fmt(x.installmentPaise)}</td>
                  <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-300">{money.fmt(x.interestPaise)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{money.fmt(x.installmentPaise + x.interestPaise)}</td>
                  <td className="px-3 py-2 text-right text-muted-foreground">{money.fmt(x.leftPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="text-xs text-muted-foreground">{t("ucalc.note")}</p>
    </div>
  );
}
