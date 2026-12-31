"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, CalendarRange, Flame, PiggyBank, Trophy } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ShareDocument } from "@/components/app/share-document";
import { PrintButton } from "@/components/app/print-button";
import { useMoney } from "@/components/app/currency";
import { NativeSelect } from "@/components/app/native-select";
import { useLang, useT } from "@/i18n/client";
import { monthName } from "@/i18n/core";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./icons";
import { categoryName, walletName } from "./types";
import { summary } from "./offline/local";
import { OfflineGate, pushQuery } from "./offline/personal-offline";
import { useLocal } from "./offline/ui";
import { goalStatus } from "./goal-status";

/**
 * Year summary: the whole year on one page — what came in, what went out, what was saved, month
 * by month, where the money went, the biggest month, and savings goals — to keep, print or
 * share as a picture / PDF. Calendar year (Jan–Dec) or the Indian financial year (Apr–Mar).
 * Worked out on the phone from the book's own copy, so it works offline.
 */

export function YearPage() {
  return (
    <OfflineGate>
      <Year />
    </OfflineGate>
  );
}

function Year() {
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  const sp = useSearchParams();
  const { book, entries, wallets, today } = useLocal();
  const fy = sp.get("fy") === "1";
  // the financial year a day falls in is named by its first year (Apr 2026 – Mar 2027 → 2026)
  const yearOf = (d: string) => (fy ? (Number(d.slice(5, 7)) >= 4 ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1) : Number(d.slice(0, 4)));
  const current = yearOf(today);
  const years = useMemo(() => {
    const ys = new Set<number>([current]);
    for (const e of entries) ys.add(yearOf(e.date));
    return [...ys].filter((y) => y <= current).sort((a, b) => b - a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, fy, current]);
  const y = Number(sp.get("y")) || current;
  const from = fy ? `${y}-04-01` : `${y}-01-01`;
  const to = fy ? `${y + 1}-03-31` : `${y}-12-31`;
  const label = fy ? `FY ${y}–${String(y + 1).slice(2)}` : String(y);
  const s = useMemo(() => summary(book, entries, from, to), [book, entries, from, to]);

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(fy ? y : y, (fy ? 3 : 0) + i, 1));
    const m = d.toISOString().slice(0, 7);
    const row = s.months.find((x) => x.month === m);
    return { month: m, incomePaise: row?.incomePaise ?? 0, expensePaise: row?.expensePaise ?? 0, future: `${m}-01` > today };
  });
  const top = Math.max(1, ...months.map((m) => Math.max(m.incomePaise, m.expensePaise)));
  const active = months.filter((m) => m.incomePaise || m.expensePaise);
  const biggest = [...active].sort((a, b) => b.expensePaise - a.expensePaise)[0];
  const thrifty = [...active].filter((m) => m.expensePaise > 0).sort((a, b) => a.expensePaise - b.expensePaise)[0];
  const savedPct = s.totals.incomePaise > 0 ? Math.round((s.totals.netPaise / s.totals.incomePaise) * 100) : null;
  const perMonth = active.length ? Math.round(s.totals.expensePaise / active.length) : 0;
  const cats = s.spending.slice(0, 8);
  const catTotal = s.spending.reduce((a, c) => a + c.totalPaise, 0) || 1;
  const goals = wallets.filter((w) => w.goal && !w.isArchived);
  const count = entries.filter((e) => e.date >= from && e.date <= to).length;
  const mShort = (m: string) => monthName(lang, m, "short").split(" ")[0];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t("ph.year.title")}
        description={t("ph.year.desc")}
        actions={
          <div className="no-print flex gap-2">
            <ShareDocument targetId="year-summary" fileName={`${book.name} ${label}`} title={`${book.name} — ${label}`} text={t("ph.year.shareText", { year: label })} path="/personal/year" allowLink={false} />
            <PrintButton />
          </div>
        }
      />
      <div className="no-print mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <CalendarRange className="size-4 text-primary" />
        <NativeSelect value={String(y)} onChange={(e) => pushQuery({ y: e.target.value })} className="w-auto min-w-32 font-medium" aria-label={t("ph.year.pick")}>
          {years.map((v) => (
            <option key={v} value={v}>
              {fy ? `FY ${v}–${String(v + 1).slice(2)}` : v}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={fy ? "1" : "0"} onChange={(e) => pushQuery({ fy: e.target.value === "1" ? "1" : null, y: null })} className="w-auto font-medium" aria-label={t("ph.year.kind")}>
          <option value="0">{t("ph.year.calendar")}</option>
          <option value="1">{t("ph.year.financial")}</option>
        </NativeSelect>
      </div>

      <article id="year-summary" className="w-full rounded-3xl bg-white text-zinc-900 shadow-card ring-1 ring-zinc-200 print:rounded-none print:shadow-none print:ring-0">
        <div className="px-4 py-5 sm:px-7 sm:py-6 print:p-0">
          <header data-row className="bg-hero rounded-2xl px-5 py-5 text-white">
            <p className="text-sm text-white/80">
              {book.name} · {t("ph.year.heading")}
            </p>
            <p className="text-3xl font-extrabold">{label}</p>
            <p className="mt-1 text-sm text-white/85">{t("ph.year.entries", { n: count })}</p>
          </header>

          <div data-row className="mt-4 grid grid-cols-3 gap-2">
            {[
              { label: t("ph.year.in"), value: s.totals.incomePaise, icon: <ArrowDownToLine />, cls: "text-emerald-700 bg-emerald-50" },
              { label: t("ph.year.out"), value: s.totals.expensePaise, icon: <ArrowUpFromLine />, cls: "text-rose-700 bg-rose-50" },
              { label: s.totals.netPaise >= 0 ? t("ph.year.saved") : t("ph.year.short"), value: Math.abs(s.totals.netPaise), icon: <PiggyBank />, cls: s.totals.netPaise >= 0 ? "text-indigo-800 bg-indigo-50" : "text-amber-800 bg-amber-50" },
            ].map((x) => (
              <div key={x.label} className={cn("rounded-2xl px-3 py-3", x.cls)}>
                <p className="flex items-center gap-1 text-[12.5px] [&_svg]:size-3.5">
                  {x.icon} {x.label}
                </p>
                <p className="text-[1.125rem] font-extrabold tabular-nums sm:text-[1.375rem]">{money.short(x.value)}</p>
              </div>
            ))}
          </div>
          <p data-row className="mt-2 text-center text-[13.5px] text-zinc-600">
            {savedPct !== null ? (savedPct >= 0 ? t("ph.year.savedPct", { pct: savedPct }) : t("ph.year.overPct", { pct: -savedPct })) : t("ph.year.noIncome")}
            {perMonth > 0 && ` · ${t("ph.year.perMonth", { amount: money.short(perMonth) })}`}
          </p>

          {/* month by month */}
          <section data-row className="mt-5">
            <h2 className="mb-2 text-[0.9375rem] font-bold">{t("ph.year.byMonth")}</h2>
            <div className="flex h-36 items-end gap-1.5 rounded-2xl bg-zinc-50 px-2 pt-3 pb-1 ring-1 ring-zinc-200">
              {months.map((m) => (
                <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5" title={`${monthName(lang, m.month)}: +${money.short(m.incomePaise)} / −${money.short(m.expensePaise)}`}>
                  <div className="flex h-full w-full items-end justify-center gap-px">
                    <span className="w-1/2 max-w-2.5 rounded-t bg-emerald-500" style={{ height: `${(m.incomePaise / top) * 100}%` }} />
                    <span className="w-1/2 max-w-2.5 rounded-t bg-rose-400" style={{ height: `${(m.expensePaise / top) * 100}%` }} />
                  </div>
                  <span className={cn("text-[10px] text-zinc-500", m.future && "opacity-40")}>{mShort(m.month)}</span>
                </div>
              ))}
            </div>
            <p className="mt-1.5 flex gap-3 text-[12px] text-zinc-500">
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-emerald-500" /> {t("ph.year.in")}
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-rose-400" /> {t("ph.year.out")}
              </span>
            </p>
          </section>

          {(biggest || thrifty) && (
            <div data-row className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {biggest && (
                <p className="flex items-center gap-2.5 rounded-2xl bg-amber-50 px-3 py-3 text-[13.5px] text-amber-950">
                  <Flame className="size-5 shrink-0 text-amber-600" />
                  <span>{t("ph.year.biggest", { month: monthName(lang, biggest.month), amount: money.short(biggest.expensePaise) })}</span>
                </p>
              )}
              {thrifty && thrifty !== biggest && (
                <p className="flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-3 py-3 text-[13.5px] text-emerald-950">
                  <Trophy className="size-5 shrink-0 text-emerald-600" />
                  <span>{t("ph.year.thrifty", { month: monthName(lang, thrifty.month), amount: money.short(thrifty.expensePaise) })}</span>
                </p>
              )}
            </div>
          )}

          {/* where the money went */}
          <section data-row className="mt-5">
            <h2 className="mb-2 text-[0.9375rem] font-bold">{t("ph.year.where")}</h2>
            {cats.length === 0 ? (
              <p className="rounded-2xl bg-zinc-50 px-3 py-3 text-sm text-zinc-500">{t("ph.year.nothing")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {cats.map((c, i) => {
                  const pct = Math.round((c.totalPaise / catTotal) * 100);
                  return (
                    <li key={c.category?._id ?? i} className="flex items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
                        <CategoryIcon category={c.category} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2 text-[14px]">
                          <span className="truncate font-semibold">{categoryName(t, c.category)}</span>
                          <span className="shrink-0 font-bold tabular-nums">{money.short(c.totalPaise)}</span>
                        </span>
                        <span className="mt-1 flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                            <span className="block h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="w-9 text-right text-[11.5px] text-zinc-500 tabular-nums">{pct}%</span>
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {s.income.length > 0 && (
            <section data-row className="mt-5">
              <h2 className="mb-2 text-[0.9375rem] font-bold">{t("ph.year.from")}</h2>
              <p className="text-[13.5px] text-zinc-700">{s.income.slice(0, 5).map((c) => `${categoryName(t, c.category)} ${money.short(c.totalPaise)}`).join(" · ")}</p>
            </section>
          )}

          {goals.length > 0 && (
            <section data-row className="mt-5">
              <h2 className="mb-2 text-[0.9375rem] font-bold">{t("ph.goal.title")}</h2>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {goals.map((w) => {
                  const g = goalStatus(w, today);
                  return (
                    <li key={w._id} className="rounded-2xl bg-violet-50 px-3 py-2.5 text-[13.5px] text-violet-950">
                      <span className="flex justify-between gap-2 font-semibold">
                        <span className="truncate">{walletName(t, w)}</span>
                        <span className="tabular-nums">{g.pct}%</span>
                      </span>
                      <span className="text-[12px] text-violet-800">
                        {money.short(g.saved)} / {money.short(g.target)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <footer data-row className="mt-5 flex items-end justify-between gap-3 text-[12px] text-zinc-500">
            <p>{t("ph.year.note")}</p>
            <span className="font-semibold text-indigo-800">MandalHisab</span>
          </footer>
        </div>
      </article>
    </div>
  );
}
