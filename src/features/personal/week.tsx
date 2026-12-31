"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/app/money";
import { SectionTitle } from "@/components/app/bits";
import { buttonVariants } from "@/components/ui/button";
import { useLang, useT } from "@/i18n/client";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EntryRow } from "./entry-dialog";
import { CategoryBars } from "./home";
import { Card } from "./server-bits";
import { summary } from "./offline/local";
import { lookup, mondayOf, shiftDay, toPEntry, weekSpending } from "./offline/model";
import { OfflineGate, pushQuery } from "./offline/personal-offline";
import { localMutate } from "./offline/store";
import { useLocal } from "./offline/ui";

/**
 * A week at a glance, Monday to Sunday: what was spent, against the week before, day by day, where
 * it went and the biggest spends. The Sunday evening summary opens it (?w= is the week's Monday).
 * Worked out on the phone, so it works offline.
 */
export function WeekPage() {
  return (
    <OfflineGate>
      <Week />
    </OfflineGate>
  );
}

/** above a narrow bar: ₹200, ₹2.6k, ₹70k, ₹1.2L */
const tiny = (p: number) => {
  const r = Math.round(p / 100);
  const cut = (n: number) => String(Math.round(n * 10) / 10).replace(n >= 10 ? /\.\d$/ : /$^/, "");
  return `₹${r < 1000 ? r : r < 99_500 ? `${cut(r / 1000)}k` : `${cut(r / 100_000)}L`}`;
};
const rupees = (p: number) => formatINR(p, { decimals: false });

function Week() {
  const t = useT();
  const lang = useLang();
  const sp = useSearchParams();
  const { book, entries, forms, today } = useLocal();
  const thisWeek = mondayOf(today);
  const asked = sp.get("w") ?? "";
  const monday = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) && asked <= today ? mondayOf(asked) : thisWeek;
  const w = useMemo(() => weekSpending(entries, monday, today), [entries, monday, today]);
  const spending = useMemo(() => summary(book, entries, w.monday, w.sunday).spending, [book, entries, w]);
  const biggest = useMemo(() => {
    const l = lookup(book);
    return entries
      .filter((e) => e.type === "expense" && e.date >= w.monday && e.date <= w.sunday)
      .sort((a, b) => b.amountPaise - a.amountPaise)
      .slice(0, 3)
      .map((e) => toPEntry(e, l));
  }, [book, entries, w]);
  const dayNames = useMemo(() => {
    const short = new Intl.DateTimeFormat(`${lang}-IN`, { weekday: "short", timeZone: "UTC" });
    return w.days.map((d) => short.format(new Date(`${d.date}T00:00:00Z`)));
  }, [w, lang]);
  const top = Math.max(1, ...w.days.map((d) => d.paise));
  const diff = Math.round((w.spentPaise - w.beforePaise) / 100) * 100;
  const Trend = diff > 0 ? TrendingUp : TrendingDown;
  const go = (m: string) => pushQuery({ w: m === thisWeek ? null : m });
  const name = monday === thisWeek ? t("pweek.this") : monday === shiftDay(thisWeek, -7) ? t("pweek.last") : null;

  return (
    <>
      <PageHeader title={t("pweek.title")} description={t("pweek.desc")} />
      <Card className="mb-4">
        <div className="-mx-2 -mt-1.5 mb-1 flex items-center justify-between">
          <button type="button" onClick={() => go(shiftDay(monday, -7))} aria-label={t("pweek.prev")} className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ChevronLeft />
          </button>
          <h2 className="min-w-0 text-center leading-tight" aria-live="polite">
            {name && <span className="block text-[1.0625rem] font-extrabold">{name}</span>}
            <span className={name ? "text-[13px] text-muted-foreground" : "text-[1.0625rem] font-extrabold"}>
              {formatDate(w.monday)} – {formatDate(w.sunday)}
            </span>
          </h2>
          <button type="button" disabled={monday === thisWeek} onClick={() => go(shiftDay(monday, 7))} aria-label={t("pweek.next")} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "disabled:opacity-30")}>
            <ChevronRight />
          </button>
        </div>
        <p className="text-sm font-semibold text-muted-foreground">{t("pweek.spent")}</p>
        <Money paise={w.spentPaise} short className="block text-3xl leading-tight font-extrabold" />
        {w.beforePaise > 0 && w.spentPaise > 0 && (
          <p className={cn("mt-1 flex items-center gap-1.5 text-sm font-medium", diff > 0 ? "text-warning-ink" : "text-success")}>
            <Trend className="size-4 shrink-0" />
            {t(diff === 0 ? (w.over ? "pweek.same" : "pweek.sameNow") : diff < 0 ? (w.over ? "pweek.less" : "pweek.lessNow") : w.over ? "pweek.more" : "pweek.moreNow", { amount: rupees(Math.abs(diff)) })}
          </p>
        )}

        {/* each day is a button to its entries */}
        {w.spentPaise > 0 && <ul className="mt-5 grid grid-cols-7 gap-1.5" aria-label={t("pweek.daily")}>
          {w.days.map((d, i) => {
            const bar = (
              <>
                <span className="h-4 text-[11px] font-semibold text-muted-foreground tabular-nums">{d.paise > 0 ? tiny(d.paise) : ""}</span>
                <span className="flex h-24 w-full items-end">
                  <span className={cn("w-full rounded-lg", d.paise === 0 ? "bg-muted" : d.date === today ? "bg-primary" : "bg-primary/45")} style={{ height: d.paise ? `${Math.max(8, (d.paise / top) * 100)}%` : 4 }} />
                </span>
                <span className={cn("text-xs", d.date === today ? "font-extrabold" : "text-muted-foreground")}>{dayNames[i]}</span>
              </>
            );
            const cls = "flex flex-col items-center gap-1 rounded-lg";
            return (
              <li key={d.date} className="min-w-0">
                {d.paise > 0 ? (
                  <Link href={`/personal/entries?from=${d.date}&to=${d.date}`} aria-label={t("pweek.dayAria", { day: formatDate(d.date), amount: rupees(d.paise) })} className={cn(cls, "active:opacity-60")}>
                    {bar}
                  </Link>
                ) : (
                  <span className={cn(cls, d.date > today && "opacity-50")}>{bar}</span>
                )}
              </li>
            );
          })}
        </ul>}
        <p className="mt-2 text-[13px] text-muted-foreground">{w.spentPaise > 0 ? t("pweek.tapDay") : t("pweek.none")}</p>
      </Card>

      {book.isMain && <WeeklyToggle on={!!book.settings.weekly} className="mb-4 bg-card ring-1 ring-border" />}

      {w.spentPaise > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <SectionTitle>{t("pweek.where")}</SectionTitle>
            <CategoryBars rows={spending.slice(0, 5)} total={w.spentPaise} t={t} empty={t("pweek.none")} />
          </Card>
          <Card>
            <SectionTitle>{t("pweek.biggest")}</SectionTitle>
            <div className="-mx-2 flex flex-col">
              {biggest.map((e) => (
                <EntryRow key={e._id} entry={e} book={forms} showDate />
              ))}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}

/** The week's spending as a notification on Sunday evening, on or off (main book only). */
export function WeeklyToggle({ on, className }: { on: boolean; className?: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<boolean | null>(null);
  const value = pending && picked !== null ? picked : on;
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl bg-muted/40 p-3", className)}>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={value}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.checked;
          setPicked(v);
          start(async () => {
            const res = await localMutate({ path: "/me/personal/settings", method: "PATCH", body: { weekly: v } });
            if (!res.ok) return void toast.error(res.error);
            toast.success(t(v ? "pweek.on" : "pweek.off"));
          });
        }}
      />
      <span aria-hidden className={cn("relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40", value ? "bg-emerald-500" : "bg-foreground/20")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", value ? "left-[1.125rem]" : "left-0.5")} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{t("pweek.toggle")}</span>
        <span className="block text-xs text-muted-foreground">{t("pweek.toggleDesc")}</span>
      </span>
    </label>
  );
}
