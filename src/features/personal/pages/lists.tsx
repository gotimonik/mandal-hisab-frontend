"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BarChart3, BellOff, BellRing, BookText, CheckSquare, HandCoins, ListOrdered, Smartphone, Trash2, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/app/page-header";
import { FilterBar, FilterField } from "@/components/app/filter-bar";
import { NativeSelect } from "@/components/app/native-select";
import { SummaryBand } from "@/components/app/summary-band";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { IconChip, SectionTitle } from "@/components/app/bits";
import { TableWrap } from "@/components/app/table-wrap";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

function Breakdown({ title, rows, total, t }: { title: string; rows: CategoryTotal[]; total: number; t: T }) {
  if (!rows.length) return null;
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06] sm:p-5">
      <SectionTitle>{title}</SectionTitle>
      <ul className="flex flex-col divide-y divide-border/60">
        {rows.map((r, i) => (
          <li key={r.category?._id ?? i} className="flex items-center gap-2 py-2 text-sm">
            <span className={cn("size-2.5 shrink-0 rounded-full", TONE_SOLID[r.category?.tone ?? "slate"])} aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">{categoryName(t, r.category)}</span>
            <span className="text-xs text-muted-foreground">{total ? Math.round((r.totalPaise / total) * 100) : 0}%</span>
            <Money paise={r.totalPaise} className="w-28 text-right font-semibold" />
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
  const from = pick("from") || `${today.slice(0, 4)}-01-01`;
  const to = pick("to") || today;
  const s = useMemo(() => summary(book, entries, from <= to ? from : to, from <= to ? to : from), [book, entries, from, to]);
  const empty = s.totals.incomePaise === 0 && s.totals.expensePaise === 0;
  return (
    <>
      <PageHeader
        title={t("ph.report.title")}
        description={t("ph.report.desc")}
        actions={
          <Link href={`/personal/passbook?from=${from}&to=${to}`} className={buttonVariants({ variant: "outline" })}>
            <BookText /> {t("ph.passbook.title")}
          </Link>
        }
      />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {presets(today).map((p) => (
          <button key={p.key} type="button" onClick={() => pushQuery({ from: p.from, to: p.to })} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors", p.from === from && p.to === to ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-foreground/10 hover:bg-muted")}>
            {t(`ph.report.presets.${p.key}` as Key)}
          </button>
        ))}
      </div>
      <FilterBar resetHref="/personal/report" local>
        <FilterField label={t("ph.list.from")}>
          <Input type="date" name="from" defaultValue={from} />
        </FilterField>
        <FilterField label={t("ph.list.to")}>
          <Input type="date" name="to" defaultValue={to} />
        </FilterField>
      </FilterBar>

      <SummaryBand
        tone={s.totals.netPaise < 0 ? "warm" : "green"}
        label={s.totals.netPaise < 0 ? t("ph.overspent") : t("ph.saved")}
        value={<Money paise={s.totals.netPaise} />}
        sub={`${formatDate(s.from)} – ${formatDate(s.to)}`}
        icon={<BarChart3 />}
        stats={[
          { label: t("ph.moneyIn"), value: <Money paise={s.totals.incomePaise} /> },
          { label: t("ph.spent"), value: <Money paise={s.totals.expensePaise} /> },
        ]}
      />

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
          <Breakdown title={t("ph.spendingBy")} rows={s.spending} total={s.totals.expensePaise} t={t} />
          <Breakdown title={t("ph.incomeBy")} rows={s.income} total={s.totals.incomePaise} t={t} />
          <section className="lg:col-span-2">
            <SectionTitle>{t("ph.report.byMonth")}</SectionTitle>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("ph.report.month")}</TableHead>
                    <TableHead className="text-right">{t("ph.report.in")}</TableHead>
                    <TableHead className="text-right">{t("ph.report.out")}</TableHead>
                    <TableHead className="text-right">{t("ph.report.net")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {s.months.map((m) => (
                    <TableRow key={m.month}>
                      <TableCell className="font-medium">{monthName(lang, m.month)}</TableCell>
                      <TableCell className="text-right">
                        <Money paise={m.incomePaise} className="text-success" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money paise={m.expensePaise} />
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        <Money paise={m.netPaise} colored />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrap>
          </section>
        </div>
      )}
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
function Entries() {
  const t = useT();
  const sp = useSearchParams();
  const { book, entries, forms, today } = useLocal();
  const str = (k: string) => sp.get(k) ?? "";
  const f = { from: str("from"), to: str("to"), type: str("type"), walletId: str("walletId"), categoryId: str("categoryId"), q: str("q") };
  const filter: EntryFilter = { from: DATE.test(f.from) ? f.from : undefined, to: DATE.test(f.to) ? f.to : undefined, type: (f.type as EntryType | "mandal" | "") || undefined, walletId: f.walletId || undefined, categoryId: f.categoryId || undefined, q: f.q || undefined };
  const page = Math.max(1, Number(str("page")) || 1);
  const query = sp.toString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => entryList(book, entries, filter, page, 50), [book, entries, query]);
  // pick several entries and delete them together (Mandal and udhar entries can't be picked)
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const pickable = (e: PEntry) => !e.mandal && !e.udhar;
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
      <PageHeader title={t("ph.list.title")} description={t("ph.list.desc")} actions={
          <>
            {list.items.some(pickable) &&
              (selecting ? (
                <Button variant="outline" onClick={stopSelecting}>
                  <X /> {t("ph.sel.done")}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setSelecting(true)}>
                  <CheckSquare /> {t("ph.sel.select")}
                </Button>
              ))}
            <LocalCsvButton name={`personal-hisab-${today}.csv`} build={() => entriesCsv(book, entries, filter)}>{t("common.downloadCsv")}</LocalCsvButton>
          </>
        }
      />
      <AddEntryTiles book={forms} compact className="hidden lg:grid" />
      <div className="lg:mt-4">
        <FilterBar resetHref="/personal/entries" local>
          <FilterField label={t("ph.list.from")}>
            <Input type="date" name="from" defaultValue={f.from} />
          </FilterField>
          <FilterField label={t("ph.list.to")}>
            <Input type="date" name="to" defaultValue={f.to} />
          </FilterField>
          <FilterField label={t("ph.list.type")}>
            <NativeSelect name="type" defaultValue={f.type}>
              <option value="">{t("ph.list.all")}</option>
              <option value="expense">{t("ph.entry.type.expense")}</option>
              <option value="income">{t("ph.entry.type.income")}</option>
              <option value="transfer">{t("ph.entry.type.transfer")}</option>
              <option value="mandal">{t("ph.mandal.filter")}</option>
            </NativeSelect>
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
          <FilterField label={t("ph.list.search")} className="col-span-2 sm:w-56">
            <Input type="search" name="q" defaultValue={f.q} maxLength={100} />
          </FilterField>
        </FilterBar>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        {boxes.map((b) => (
          <div key={b.label} className="rounded-2xl bg-card px-3 py-2.5 shadow-card ring-1 ring-foreground/[0.06]">
            <p className="truncate text-xs text-muted-foreground">{b.label}</p>
            <Money paise={b.paise} colored={b.colored} className={`font-bold ${b.cls}`} />
          </div>
        ))}
      </div>

      {days.length === 0 ? (
        <EmptyState icon={<ListOrdered />} title={t("ph.list.none")} description={t("ph.list.noneDesc")} />
      ) : (
        <div className="flex flex-col gap-3">
          {days.map((d) => (
            <section key={d.date} className="rounded-2xl bg-card px-2 py-2 shadow-card ring-1 ring-foreground/[0.06]">
              <header className="flex flex-wrap items-baseline justify-between gap-x-3 px-2 pt-1 pb-1.5">
                <h2 className="text-sm font-bold">{formatDate(d.date)}</h2>
                <p className="text-xs text-muted-foreground">{t("ph.list.dayTotal", { out: formatINRPlain(d.out), in: formatINRPlain(d.in) })}</p>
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
