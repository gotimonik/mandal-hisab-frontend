"use client";

import { useEffect, useState } from "react";
import { Check, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The home page hero's register card: a page of the Mandal's hisab book. The month's latest hapta
 * entries are written in one after another and the "collected" total grows with each one — the one
 * moving moment on the page. All names and figures are sample data. With reduced motion everything
 * is shown at once.
 */
const ENTRIES = [
  { date: "20 Oct", name: "Mahesh Patel", mode: "Cash", amount: 1000 },
  { date: "20 Oct", name: "Kiran Shah", mode: "UPI", amount: 500, note: "part" },
  { date: "20 Oct", name: "Jayesh Desai", mode: "Cash", amount: 1000 },
  { date: "20 Oct", name: "Hetal Joshi", mode: "UPI", amount: 1000 },
  { date: "21 Oct", name: "Ramesh Parmar", mode: "Cash", amount: 1000 },
];
const EXPECTED = 50000;
const FINAL = 38000;
const BEFORE = FINAL - ENTRIES.reduce((s, e) => s + e.amount, 0);
const START_MS = 500;
const STEP_MS = 420;

const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

export function HisabLedger({ className }: { className?: string }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = ENTRIES.map((_, i) => window.setTimeout(() => setShown(i + 1), still ? 0 : START_MS + i * STEP_MS + 150));
    return () => timers.forEach(clearTimeout);
  }, []);

  const total = BEFORE + ENTRIES.slice(0, shown).reduce((s, e) => s + e.amount, 0);
  const pct = Math.round((total / EXPECTED) * 100);
  const doneAt = START_MS + ENTRIES.length * STEP_MS + 300;

  return (
    <figure className={cn("relative mx-auto w-full max-w-[25rem]", className)} aria-label="Illustration: a page of a Mandal's hisab in MandalHisab, with sample data">
      {/* the pages underneath */}
      <div aria-hidden className="absolute inset-x-3 -bottom-2.5 top-3 rounded-[1.6rem] bg-white/10 ring-1 ring-white/10 lg:rotate-[3deg]" />
      <div aria-hidden className="absolute inset-x-6 -bottom-5 top-6 rounded-[1.6rem] bg-white/5 ring-1 ring-white/5 lg:rotate-[6deg]" />

      <div className="relative overflow-hidden rounded-[1.6rem] bg-[#fdfcf9] text-[#1c1a3a] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] ring-1 ring-black/5 lg:-rotate-[1.5deg]">
        {/* heading */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1c1a3a]/10 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-[#1c1a3a]/55">Shree Ganesh Mandal</p>
            <p className="font-display text-lg leading-tight font-bold tracking-tight">October hapta</p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-600/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">Balanced</span>
        </div>

        {/* ruled page with the red margin line of a register */}
        <div className="relative">
          <span aria-hidden className="absolute inset-y-0 left-[4.1rem] w-px bg-rose-500/35" />
          <ul>
            {ENTRIES.map((e, i) => (
              <li
                key={e.name}
                className="ledger-row flex h-11 items-center gap-3 border-b border-sky-900/[0.07] pr-5 pl-3 text-sm"
                style={{ animationDelay: `${START_MS + i * STEP_MS}ms` }}
              >
                <span className="w-12 shrink-0 text-[11px] text-[#1c1a3a]/45 tabular-nums">{e.date}</span>
                <span className="min-w-0 flex-1 truncate pl-2 font-medium">
                  {e.name}
                  {e.note && <span className="ml-1.5 text-[11px] font-normal text-[#1c1a3a]/45">{e.note}</span>}
                </span>
                <span className="hidden text-[11px] text-[#1c1a3a]/45 min-[360px]:inline">{e.mode}</span>
                <span className="w-16 text-right font-semibold tabular-nums">{inr(e.amount)}</span>
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#f2b441] text-[#1d1600]">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              </li>
            ))}
          </ul>

          {/* the total, ruled off the way an accountant does: one line above, two below */}
          <div className="px-5 pt-3 pb-4 pl-[4.85rem]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-[#1c1a3a]/60">Collected so far</span>
              <span className="border-t border-b-[3px] border-double border-[#1c1a3a]/70 py-0.5 font-display text-2xl font-bold tracking-tight tabular-nums" aria-live="off">
                {inr(total)}
              </span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#1c1a3a]/[0.08]">
              <div className="h-full rounded-full bg-[#4f46e5] transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-[#1c1a3a]/55 tabular-nums">
              {pct}% of {inr(EXPECTED)} expected
            </p>
          </div>
        </div>
      </div>

      {/* what happens next — the member gets a receipt */}
      <figcaption
        className="ledger-after relative mt-4 flex items-center gap-2.5 rounded-2xl bg-white/10 px-3.5 py-2.5 text-sm text-white ring-1 ring-white/15 backdrop-blur sm:absolute sm:-bottom-16 sm:-left-8 sm:mt-0 sm:w-max sm:bg-indigo-950/85 lg:-left-14"
        style={{ animationDelay: `${doneAt}ms` }}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
          <MessageCircle className="size-4" />
        </span>
        <span className="leading-snug">
          Receipt sent to Ramesh <span className="text-white/60">on WhatsApp</span>
        </span>
      </figcaption>
    </figure>
  );
}
