"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BarChart3, BellOff, BellRing, BookText, CheckSquare, ChevronLeft, ChevronRight, HandCoins, ListOrdered, Search, Smartphone, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { canChange } from "../family-rules";
import { PageHeader } from "@/components/app/page-header";
import { FilterBar, FilterField } from "@/components/app/filter-bar";
import { NativeSelect } from "@/components/app/native-select";
import { SummaryBand } from "@/components/app/summary-band";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { CategoryIcon } from "../icons";
import { IconChip, ProgressBar, SectionTitle } from "@/components/app/bits";
import { apiRead } from "@/app/actions/api";
import { deleteEntry, isGuest } from "../offline/store";
import { useLang, useT } from "@/i18n/client";
import { monthName, type Key, type T } from "@/i18n/core";
import { formatDate, formatDateTime, formatINR as formatINRPlain } from "@/lib/format";
import { TONE_SOLID } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { AddEntryTiles, EntryRow } from "../entry-dialog";
import { MonthsChart } from "../charts";
import { ReminderCard, ReminderDialog } from "../reminders";
import { Card } from "../server-bits";
import { categoryName, walletName, type CategoryTotal, type EntryType, type PEntry, type PReminder } from "../types";
import { entriesCsv, entryList, reminderList, summary, type EntryFilter } from "../offline/local";
import { monthRange, shiftDay, shiftMonth } from "../offline/model";
import { VsLastMonth } from "../vs-last-month";
import { ShowCurrent } from "@/components/app/show-current";
import { OfflineGate, pushQuery } from "../offline/personal-offline";
import { LocalCsvButton, LocalPagination, useLocal } from "../offline/ui";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------------------------------------------ report */

const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthStart = (y: number, m: number) => new Date(Date.UTC(y, m, 1));
const monthEnd = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0));
function presets(today: string) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  return [
    { key: "thisMonth", from: iso(monthStart(y, m)), to: today },
    { key: "lastMonth", from: iso(monthStart(y, m - 1)), to: iso(monthEnd(y, m - 1)) },
    { key: "last3", from: iso(monthStart(y, m - 2)), to: today },
    { key: "thisYear", from: `${y}-01-01`, to: today },
    { key: "lastYear", from: `${y - 1}-01-01`, to: `${y - 1}-12-31` },
  ];
}

function Breakdown({ title, rows, total, t, q }: { title: string; rows: CategoryTotal[]; total: number; t: T; /** the period, for the list behind each row */ q: string }) {
  if (!rows.length) return null;
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06] sm:p-5">
      <SectionTitle>{title}</SectionTitle>
      <ul className="flex flex-col divide-y divide-border/60">
        {rows.map((r, i) => (
          <li key={r.category?._id ?? i}>
            {/* tap: the entries behind this figure */}
            <Link href={r.category ? `/personal/entries?categoryId=${r.category._id}&${q}` : `/personal/entries?${q}`} className="flex min-h-14 items-center gap-3 text-sm active:bg-muted">
              <IconChip tone={r.category?.tone ?? "slate"} size="sm">
                <CategoryIcon category={r.category} />
              </IconChip>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{categoryName(t, r.category)}</span>
                  <Money paise={r.totalPaise} short className="font-bold" />
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <ProgressBar value={total ? (r.totalPaise / total) * 100 : 0} className="h-1.5 flex-1" barClassName={TONE_SOLID[r.category?.tone ?? "slate"].split(" ")[0]} label={categoryName(t, r.category)} />
                  <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{total ? Math.round((r.totalPaise / total) * 100) : 0}%</span>
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ReportPage() {
  return (
    <OfflineGate>
      <Report />
    </OfflineGate>
  );
}
function Report() {
  const t = useT();
  const lang = useLang();
  const sp = useSearchParams();
  const { book, entries, today } = useLocal();
  const pick = (k: string) => {
    const v = sp.get(k);
    return v && DATE.test(v) ? v : "";
  };
  const from = pick("from") || `${today.slice(0, 7)}-01`;
  const to = pick("to") || today;
  const s = useMemo(() => summary(book, entries, from <= to ? from : to, from <= to ? to : from), [book, entries, from, to]);
  // "a day": counted from the first entry, when the hisab was started inside this period
  const first = useMemo(() => entries.reduce((a, e) => (e.date < a ? e.date : a), today), [entries, today]);
  const nDays = Math.max(1, Math.round((Date.parse(s.to) - Date.parse(first > s.from ? first : s.from)) / 86_400_000) + 1);
  const empty = s.totals.incomePaise === 0 && s.totals.expensePaise === 0;
  return (
    <>
      <PageHeader title={t("ph.report.title")} description={t("ph.report.desc")} />
      <div className="scrollbar-none -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 py-0.5">
        {presets(today).map((p) => (
          <button key={p.key} type="button" aria-current={p.from === from && p.to === to ? "true" : undefined} onClick={() => pushQuery({ from: p.from, to: p.to })} className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 transition-colors", p.from === from && p.to === to ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-foreground/10 hover:bg-muted")}>
            {t(`ph.report.presets.${p.key}` as Key)}
          </button>
        ))}
        <ShowCurrent />
      </div>
      {/* any other days: changes as they are picked */}
      <div className="no-print mb-4 grid max-w-md grid-cols-2 gap-2.5">
        {([["from", from], ["to", to]] as const).map(([k, v]) => (
          <label key={k} className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground">
            {t(k === "from" ? "ph.list.from" : "ph.list.to")}
            <Input type="date" value={v} onChange={(e) => DATE.test(e.target.value) && pushQuery({ from, to, [k]: e.target.value })} className="text-foreground" />
          </label>
        ))}
      </div>

      <SummaryBand
        tone={s.totals.netPaise < 0 ? "warm" : "green"}
        label={s.totals.netPaise < 0 ? t("ph.overspent") : t("ph.saved")}
        value={<Money paise={s.totals.netPaise} short />}
        sub={`${formatDate(s.from)} – ${formatDate(s.to)}`}
        icon={<BarChart3 />}
        stats={[
          { label: t("ph.moneyIn"), value: <Money paise={s.totals.incomePaise} short /> },
          { label: t("ph.spent"), value: <Money paise={s.totals.expensePaise} short /> },
        ]}
      />

      {!empty && (
        <div className="mb-4 flex flex-col gap-1.5 px-1">
          {from.slice(8) === "01" && from.slice(0, 7) === to.slice(0, 7) && (to === today || to === monthRange(from.slice(0, 7)).end) && <VsLastMonth entries={entries} month={from.slice(0, 7)} today={today} />}
          <p className="text-[13px] text-muted-foreground">{t("pday.perDayAvg", { amount: formatINRPlain(Math.round(s.totals.expensePaise / nDays / 100) * 100, { decimals: false }) })}</p>
        </div>
      )}
      {empty ? (
        <EmptyState icon={<BarChart3 />} title={t("ph.report.nothing")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {s.months.length > 1 && (
            <section className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06] sm:p-5 lg:col-span-2">
              <SectionTitle>{t("ph.report.byMonth")}</SectionTitle>
              <MonthsChart months={s.months} />
            </section>
          )}
          <Breakdown title={t("ph.spendingBy")} rows={s.spending} total={s.totals.expensePaise} t={t} q={`from=${s.from}&to=${s.to}`} />
          <Breakdown title={t("ph.incomeBy")} rows={s.income} total={s.totals.incomePaise} t={t} q={`from=${s.from}&to=${s.to}`} />
          {s.months.length > 1 && (
            <section className="lg:col-span-2">
              <SectionTitle>{t("ph.report.byMonth")}</SectionTitle>
              <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
                {[...s.months].reverse().map((m) => (
                  <li key={m.month}>
                    <Link href={`/personal/entries?month=${m.month}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-muted">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.9375rem] font-semibold">{monthName(lang, m.month)}</span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {t("ph.report.in")} <Money paise={m.incomePaise} short className="text-success" /> · {t("ph.report.out")} <Money paise={m.expensePaise} short />
                        </span>
                      </span>
                      <span className="text-right">
                        <Money paise={m.netPaise} short colored className="block font-bold" />
                        <span className="block text-xs text-muted-foreground">{t("ph.report.net")}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <Link href={`/personal/passbook?from=${from}&to=${to}`} className="mt-4 flex min-h-16 items-center gap-3 rounded-2xl bg-card px-4 py-3 shadow-card ring-1 ring-foreground/[0.06] active:bg-muted">
        <IconChip tone="slate" size="sm">
          <BookText />
        </IconChip>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold">{t("ph.passbook.title")}</span>
          <span className="block text-xs text-muted-foreground">{t("pday.passbookSub")}</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
    </>
  );
}

/* ------------------------------------------------------------------ entries */

export function EntriesPage() {
  return (
    <OfflineGate>
      <Entries />
    </OfflineGate>
  );
}
/** Searches as you type, on the device: the note, the category, or an exact amount. */
function EntrySearch({ q }: { q: string }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  // changed some other way (Reset, Back): show it, but never over what is being typed
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = q;
  }, [q]);
  const go = (v: string) => {
    const url = new URL(window.location.href);
    if (v.trim()) url.searchParams.set("q", v.trim());
    else url.searchParams.delete("q");
    url.searchParams.delete("page");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  };
  return (
    <div role="search" className="no-print relative mb-3">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input ref={input} type="search" enterKeyHint="search" defaultValue={q} maxLength={100} onChange={(e) => go(e.target.value)} aria-label={t("ph.list.search")} placeholder={t("pday.searchPh")} className="h-12 rounded-2xl bg-card pl-11" />
    </div>
  );
}

function Entries() {
  const t = useT();
  const lang = useLang();
  const sp = useSearchParams();
  const { book, entries, forms, today } = useLocal();
  const str = (k: string) => sp.get(k) ?? "";
  const f = { from: str("from"), to: str("to"), type: str("type"), walletId: str("walletId"), categoryId: str("categoryId"), by: str("by"), q: str("q") };
  // a month at a time, this one first; looking for something (dates, a wallet, words) looks in all of them
  const picked = !!(f.from || f.to || f.walletId || f.categoryId || f.by || f.q);
  const monthParam = str("month");
  const month = picked || monthParam === "all" ? null : /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const range = month ? monthRange(month) : null;
  const catWords = useMemo(() => new Map(book.categories.map((k) => [k._id, categoryName(t, k)])), [book.categories, t]);
  const filter: EntryFilter = { words: (e) => (e.categoryId ? (catWords.get(e.categoryId) ?? "") : ""), from: range ? range.start : DATE.test(f.from) ? f.from : undefined, to: range ? range.end : DATE.test(f.to) ? f.to : undefined, type: (f.type as EntryType | "mandal" | "") || undefined, walletId: f.walletId || undefined, categoryId: f.categoryId || undefined, by: f.by || undefined, q: f.q || undefined };
  const page = Math.max(1, Number(str("page")) || 1);
  const query = sp.toString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => entryList(book, entries, filter, page, 50), [book, entries, query]);
  // pick several entries and delete them together (Mandal and udhar entries can't be picked)
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const pickable = (e: PEntry) => !e.mandal && !e.udhar && canChange(e, book.family, book.user);
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSel(new Set());
  };
  const deleteSelected = () => {
    const ids = [...sel];
    for (const id of ids) deleteEntry(id);
    toast.success(t("ph.sel.deleted", { n: ids.length }));
    setConfirm(false);
    stopSelecting();
  };

  // group by day, newest first
  const days: { date: string; items: PEntry[]; in: number; out: number }[] = [];
  for (const e of list.items) {
    let d = days.at(-1);
    if (!d || d.date !== e.date) days.push((d = { date: e.date, items: [], in: 0, out: 0 }));
    d.items.push(e);
    if (e.type === "income" || e.type === "in") d.in += e.amountPaise;
    if (e.type === "expense" || e.type === "out") d.out += e.amountPaise;
  }
  const tt = list.totals;
  // Mandal money (in / out) moves the balance without being income or spending
  const moved = tt.inPaise > 0 || tt.outPaise > 0;
  const boxes = moved
    ? [
        { label: t("ph.moneyIn"), paise: tt.incomePaise + tt.inPaise, cls: "text-success" },
        { label: t("ph.list.moneyOut"), paise: tt.expensePaise + tt.outPaise, cls: "" },
        { label: t("ph.list.net"), paise: tt.incomePaise + tt.inPaise - tt.expensePaise - tt.outPaise, colored: true, cls: "" },
      ]
    : [
        { label: t("ph.moneyIn"), paise: tt.incomePaise, cls: "text-success" },
        { label: t("ph.spent"), paise: tt.expensePaise, cls: "" },
        { label: tt.netPaise < 0 ? t("ph.overspent") : t("ph.saved"), paise: tt.netPaise, colored: true, cls: "" },
      ];

  return (
    <>
      <PageHeader title={t("ph.list.title")} description={t("ph.list.desc")} />
      <AddEntryTiles book={forms} compact className="mb-4 hidden lg:grid" />
      <EntrySearch q={f.q} />
      <div role="group" aria-label={t("ph.list.type")} className="no-print scrollbar-none -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 py-0.5">
        {(["", "expense", "income", "transfer", "mandal"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={f.type === k} onClick={() => pushQuery({ type: k || null, page: null })} className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1", f.type === k ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border active:bg-muted")}>
            {k === "" ? t("ph.list.all") : k === "mandal" ? t("ph.mandal.filter") : t(`ph.entry.kind.${k}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-2">
      {!picked && (
        <div className="no-print flex h-10 min-w-[14.5rem] flex-1 items-center rounded-full bg-card px-0.5 ring-1 ring-border">
          <Button type="button" variant="ghost" size="icon" aria-label={t("ph.prevMonth")} disabled={!month} onClick={() => month && pushQuery({ month: shiftMonth(month, -1), page: null })}>
            <ChevronLeft />
          </Button>
          <h2 className="min-w-0 flex-1 truncate text-center text-[0.9375rem] font-bold">{month ? monthName(lang, month, "short") : t("ph.list.all")}</h2>
          <Button type="button" variant="ghost" size="icon" aria-label={t("ph.nextMonth")} disabled={!month || month >= today.slice(0, 7)} onClick={() => month && pushQuery({ month: shiftMonth(month, 1) === today.slice(0, 7) ? null : shiftMonth(month, 1), page: null })}>
            <ChevronRight />
          </Button>
          <button type="button" aria-pressed={!month} onClick={() => pushQuery({ month: month ? "all" : null, page: null })} className={cn("h-9 shrink-0 rounded-full px-2.5 text-sm font-semibold", month ? "text-primary active:bg-muted" : "bg-secondary text-primary")}>
            {t("pday.allTime")}
          </button>
        </div>
      )}
      <FilterBar resetHref="/personal/entries" local>
        <input type="hidden" name="type" value={f.type} />
        <input type="hidden" name="q" value={f.q} />
        <FilterField label={t("ph.list.from")}>
          <Input type="date" name="from" defaultValue={f.from} />
        </FilterField>
        <FilterField label={t("ph.list.to")}>
          <Input type="date" name="to" defaultValue={f.to} />
        </FilterField>
        <FilterField label={t("ph.list.category")}>
          <NativeSelect name="categoryId" defaultValue={f.categoryId}>
            <option value="">{t("ph.list.all")}</option>
            {book.categories.map((k) => (
              <option key={k._id} value={k._id}>
                {categoryName(t, k)}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        {book.family && (
          <FilterField label={t("fam.who")}>
            <NativeSelect name="by" defaultValue={f.by}>
              <option value="">{t("fam.everyone")}</option>
              {[...book.family.people, ...book.family.past].map((p) => (
                <option key={p._id} value={p._id}>
                  {p._id === book.user ? t("fam.you") : p.name}
                </option>
              ))}
            </NativeSelect>
          </FilterField>
        )}
        {book.wallets.length > 1 && (
          <FilterField label={t("ph.list.wallet")}>
            <NativeSelect name="walletId" defaultValue={f.walletId}>
              <option value="">{t("ph.list.all")}</option>
              {book.wallets.map((x) => (
                <option key={x._id} value={x._id}>
                  {walletName(t, x)}
                </option>
              ))}
            </NativeSelect>
          </FilterField>
        )}
      </FilterBar>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        {boxes.map((b) => (
          <div key={b.label} className="rounded-2xl bg-card px-3 py-2.5 shadow-card ring-1 ring-foreground/[0.06]">
            <p className="truncate text-xs text-muted-foreground">{b.label}</p>
            <Money paise={Math.round(b.paise / 100) * 100} short colored={b.colored} className={`font-bold ${b.cls}`} />
          </div>
        ))}
      </div>

      {list.total > 0 && (
        <div className="no-print mb-2 flex items-center gap-2 pl-1">
          <span className="flex-1 text-sm font-semibold text-muted-foreground">{t("pday.nEntries", { n: list.total })}</span>
          {list.items.some(pickable) && (
            <Button variant="outline" size="sm" onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
              {selecting ? <X /> : <CheckSquare />} {selecting ? t("ph.sel.done") : t("ph.sel.select")}
            </Button>
          )}
          <LocalCsvButton name={`personal-hisab-${month ?? today}.csv`} build={() => entriesCsv(book, entries, filter)}>CSV</LocalCsvButton>
        </div>
      )}
      {days.length === 0 ? (
        <EmptyState icon={<ListOrdered />} title={month ? t("pday.nothingMonth", { month: monthName(lang, month) }) : t("ph.list.none")} description={month ? t("pday.nothingMonthDesc") : t("ph.list.noneDesc")} />
      ) : (
        <div className="flex flex-col gap-3">
          {days.map((d) => (
            <section key={d.date} className="rounded-2xl bg-card px-2 py-2 shadow-card ring-1 ring-foreground/[0.06]">
              <header className="flex flex-wrap items-baseline justify-between gap-x-3 px-2 pt-1 pb-1.5">
                <h2 className="text-sm font-bold">{d.date === today ? t("pday.today") : d.date === shiftDay(today, -1) ? t("pday.yesterday") : formatDate(d.date)}</h2>
                <p className="flex gap-2.5 text-xs font-semibold tabular-nums">
                  {d.in > 0 && <span className="text-success">+ {formatINRPlain(d.in, { decimals: d.in % 100 !== 0 })}</span>}
                  {d.out > 0 && <span className="text-muted-foreground">− {formatINRPlain(d.out, { decimals: d.out % 100 !== 0 })}</span>}
                </p>
              </header>
              {d.items.map((e) =>
                selecting ? (
                  <div
                    key={e._id}
                    role="checkbox"
                    aria-checked={sel.has(e._id)}
                    aria-disabled={!pickable(e)}
                    tabIndex={pickable(e) ? 0 : -1}
                    onClick={() => pickable(e) && toggle(e._id)}
                    onKeyDown={(ev) => (ev.key === " " || ev.key === "Enter") && pickable(e) && (ev.preventDefault(), toggle(e._id))}
                    className={cn("flex items-center gap-1 rounded-xl pl-2", pickable(e) ? "cursor-pointer" : "opacity-50", sel.has(e._id) && "bg-primary/8")}
                    title={pickable(e) ? undefined : t("ph.sel.notHere")}
                  >
                    <Checkbox checked={sel.has(e._id)} disabled={!pickable(e)} tabIndex={-1} className="pointer-events-none size-5" />
                    <div className="pointer-events-none min-w-0 flex-1">
                      <EntryRow entry={e} book={forms} />
                    </div>
                  </div>
                ) : (
                  <EntryRow key={e._id} entry={e} book={forms} />
                ),
              )}
            </section>
          ))}
        </div>
      )}
      <LocalPagination page={list.page} pageSize={list.pageSize} total={list.total} />
      {selecting && (
        <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 mx-auto mt-3 flex w-full max-w-md items-center gap-2 rounded-2xl bg-foreground px-3 py-2 text-background shadow-lg md:bottom-4">
          <span className="flex-1 text-sm font-semibold">{t("ph.sel.selected", { n: sel.size })}</span>
          <Button size="sm" variant="ghost" className="text-background hover:bg-background/15 hover:text-background" onClick={() => setSel(new Set(list.items.filter(pickable).map((e) => e._id)))}>
            {t("ph.sel.all")}
          </Button>
          <Button size="sm" variant="destructive" disabled={sel.size === 0} onClick={() => setConfirm(true)}>
            <Trash2 /> {t("ph.sel.delete")}
          </Button>
        </div>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ph.sel.title", { n: sel.size })}</DialogTitle>
            <DialogDescription>{t("ph.sel.desc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              {t("ph.sel.keep")}
            </Button>
            <Button variant="destructive" onClick={deleteSelected}>
              <Trash2 /> {t("ph.sel.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ reminders */

export function RemindersPage() {
  return (
    <OfflineGate>
      <Reminders />
    </OfflineGate>
  );
}
function Reminders() {
  const t = useT();
  const sp = useSearchParams();
  const { book, today } = useLocal();
  const list = useMemo(() => reminderList(book, today), [book, today]);
  // looking at this page = the alerts are read (on the server, when there's internet)
  useEffect(() => {
    if (navigator.onLine !== false && !isGuest()) void apiRead("/me/personal/reminders?markRead=1").catch(() => {});
  }, []);
  const groups: { key: string; title: string; rows: PReminder[] }[] = [
    { key: "overdue", title: t("ph.rem.groups.overdue"), rows: list.reminders.filter((r) => r.status === "overdue") },
    { key: "today", title: t("ph.rem.groups.today"), rows: list.reminders.filter((r) => r.status === "today") },
    { key: "soon", title: t("ph.rem.groups.soon"), rows: list.reminders.filter((r) => r.status === "soon") },
    { key: "later", title: t("ph.rem.groups.later"), rows: list.reminders.filter((r) => r.status === "later") },
  ];
  const done = list.reminders.filter((r) => r.status === "done");
  const card = (r: PReminder) => <ReminderCard key={r._id} r={r} categories={book.categories} wallets={book.wallets} />;
  return (
    <>
      <PageHeader
        title={t("ph.tabs.reminders")}
        description={t("ph.rem.desc")}
        actions={
          <div className="flex flex-wrap gap-2">
            <ReminderDialog kind="receive" categories={book.categories} wallets={book.wallets} defaultOpen={sp.get("new") === "receive"} />
            <ReminderDialog categories={book.categories} wallets={book.wallets} defaultOpen={sp.get("new") === "1"} />
          </div>
        }
      />

      <div className="mb-5 flex items-start gap-3 rounded-2xl bg-amber-500/8 p-3.5 ring-1 ring-amber-500/20">
        <IconChip tone="amber" size="sm">
          <Smartphone />
        </IconChip>
        <p className="text-sm">
          <b>{t("ph.rem.howTitle")}</b>
          <span className="block text-xs text-muted-foreground">{t("ph.rem.howDesc")}</span>
        </p>
      </div>

      {list.reminders.length === 0 ? (
        <EmptyState icon={<BellRing />} title={t("ph.rem.emptyTitle")} description={t("ph.rem.emptyDesc")} action={<ReminderDialog categories={book.categories} wallets={book.wallets} />} />
      ) : (
        <div className="flex flex-col gap-6">
          {groups
            .filter((g) => g.rows.length)
            .map((g) => (
              <section key={g.key} aria-label={g.title}>
                <SectionTitle>{g.title}</SectionTitle>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{g.rows.map(card)}</div>
              </section>
            ))}
          {done.length > 0 && (
            <details className="group">
              <summary className="mb-2 cursor-pointer list-none text-sm font-bold text-muted-foreground [&::-webkit-details-marker]:hidden">{t("ph.rem.groups.done", { n: done.length })}</summary>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{done.map(card)}</div>
            </details>
          )}
        </div>
      )}

      <section className="mt-8" aria-label={t("ph.rem.alerts")}>
        <SectionTitle>{t("ph.rem.alerts")}</SectionTitle>
        <Card>
          {list.alerts.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <BellOff className="size-4" /> {t("ph.rem.noAlerts")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border/60">
              {list.alerts.map((a) => (
                <li key={a._id} className="flex items-start gap-3 py-2.5">
                  <IconChip tone={a.type.startsWith("personal.budget") ? (a.type.endsWith("over") ? "rose" : "amber") : a.type === "personal.collect" ? "emerald" : "sky"} size="sm">
                    {a.type === "personal.collect" ? <HandCoins /> : <BellRing />}
                  </IconChip>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm", a.unread ? "font-bold" : "font-medium")}>{a.title}</p>
                    <p className="text-xs text-muted-foreground">{a.body}</p>
                    <p className="text-[11px] text-muted-foreground">{formatDateTime(a.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </>
  );
}
