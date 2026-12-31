"use client";

import { MoreMenu } from "@/components/app/more-menu";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Brush, Check, CheckCircle2, ChevronLeft, ChevronRight, Droplets, House, IndianRupee, Milk, Minus, Newspaper, Pencil, Plus, RotateCcw, X, Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { IconChip, SectionTitle } from "@/components/app/bits";
import { Field, FormError } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { ChoicePills, SubmitButton } from "@/components/app/form-bits";
import { ActionButton } from "@/components/app/action-button";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLang, useT } from "@/i18n/client";
import { monthName, type Key, type T } from "@/i18n/core";
import { formatDate, formatINR, paiseToRupeeInput } from "@/lib/format";
import { optionalRupees } from "@/lib/schemas";
import type { Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { Card } from "./server-bits";
import { categoryName, walletName } from "./types";
import { daysInMonth, HOUSEHOLD_KINDS, HOUSEHOLD_UNITS, monthBill, qtyOn, usualOn, weekdayOf, type HouseholdKind, type HouseholdUnit } from "./offline/household";
import { shiftMonth, type BookData, type RawHousehold } from "./offline/model";
import { localMutate } from "./offline/store";
import { OfflineGate, pushQuery } from "./offline/personal-offline";
import { useLocal } from "./offline/ui";

/**
 * Household hisab: the milkman, the newspaper, the maid, water cans. Tap the days that were
 * different from usual; the month's bill works itself out and is paid in one tap (one spending
 * entry). Drawn from the device's copy of the book, so it all works offline.
 */

const KIND: Record<HouseholdKind, { icon: typeof Milk; tone: Tone; unit: HouseholdUnit; pricing: "unit" | "month"; qty: number; category: string }> = {
  milk: { icon: Milk, tone: "sky", unit: "litre", pricing: "unit", qty: 1, category: "groceries" },
  newspaper: { icon: Newspaper, tone: "slate", unit: "paper", pricing: "unit", qty: 1, category: "bills" },
  maid: { icon: Brush, tone: "pink", unit: "visit", pricing: "month", qty: 1, category: "home" },
  water: { icon: Droplets, tone: "indigo", unit: "can", pricing: "unit", qty: 0, category: "bills" },
  other: { icon: House, tone: "amber", unit: "piece", pricing: "unit", qty: 1, category: "home" },
};

const fmtQty = (q: number) => String(Math.round(q * 100) / 100);
const pad = (n: number) => String(n).padStart(2, "0");
const unitName = (t: T, u: HouseholdUnit) => t(`ph.hh.units.${u}` as Key);
/** the month's entry is still there (deleting the entry = not paid any more) */
const paidFor = (h: RawHousehold, month: string, entryIds: Set<string>) => (h.paid[month] && entryIds.has(h.paid[month].entryId) ? h.paid[month] : null);

function HhIcon({ kind, size = "sm" }: { kind: HouseholdKind; size?: "sm" | "md" }) {
  const k = KIND[kind];
  return (
    <IconChip tone={k.tone} size={size}>
      <k.icon />
    </IconChip>
  );
}

export function HouseholdPage() {
  return (
    <OfflineGate>
      <Household />
    </OfflineGate>
  );
}

function Household() {
  const sp = useSearchParams();
  const { book, entries, today } = useLocal();
  const raw = sp.get("month");
  const month = raw && /^\d{4}-\d{2}$/.test(raw) && raw <= today.slice(0, 7) ? raw : today.slice(0, 7);
  const entryIds = useMemo(() => new Set(entries.map((e) => e._id)), [entries]);
  const item = (book.household ?? []).find((h) => h._id === sp.get("item"));
  return item ? <ItemView h={item} book={book} month={month} today={today} entryIds={entryIds} /> : <ListView book={book} today={today} entryIds={entryIds} />;
}

/* ------------------------------------------------------------------ the list */

function ListView({ book, today, entryIds }: { book: BookData; today: string; entryIds: Set<string> }) {
  const t = useT();
  const lang = useLang();
  const month = today.slice(0, 7);
  const last = shiftMonth(month, -1);
  const all = book.household ?? [];
  const active = all.filter((h) => !h.isArchived);
  const hidden = all.filter((h) => h.isArchived);
  const soFar = active.reduce((a, h) => a + monthBill(h, month, today).amountPaise, 0);
  return (
    <>
      <PageHeader title={t("ph.hh.title")} description={t("ph.hh.desc")} actions={<HouseholdDialog book={book} today={today} />} />
      {active.length === 0 ? (
        <EmptyState icon={<Milk />} title={t("ph.hh.emptyTitle")} description={t("ph.hh.emptyDesc")} action={<HouseholdDialog book={book} today={today} />} />
      ) : (
        <>
          <div className="bg-hero mb-4 rounded-[20px] p-5">
            <p className="text-[0.9375rem] text-white/80">{t("ph.hh.monthSoFar", { month: monthName(lang, month) })}</p>
            <Money paise={soFar} className="text-[1.875rem] leading-tight font-extrabold" />
          </div>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {active.map((h) => {
              const now = monthBill(h, month, today);
              const prev = monthBill(h, last);
              const prevPaid = paidFor(h, last, entryIds);
              const prevDue = !prevPaid && prev.amountPaise > 0 && h.startDate <= `${last}-31`;
              return (
                <li key={h._id}>
                  <Link href={`/personal/household?item=${h._id}`} className="block rounded-[20px] bg-card p-4 ring-1 ring-border transition-colors hover:bg-muted/50 active:bg-muted">
                    <div className="flex items-center gap-3">
                      <HhIcon kind={h.kind} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[1.0625rem] font-bold">{h.name}</span>
                        <span className="block truncate text-sm text-muted-foreground">{usualLine(t, h)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <Money paise={now.amountPaise} className="block text-lg font-extrabold" />
                        <span className="text-xs text-muted-foreground">{t("ph.hh.soFar")}</span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                    </div>
                    {prevDue && (
                      <p className="mt-3 rounded-xl bg-gold/25 px-3 py-2 text-sm font-semibold text-[#6b4f0b]">
                        {t("ph.hh.payLast", { month: monthName(lang, last), amount: formatINR(prev.amountPaise) })}
                      </p>
                    )}
                    {prevPaid && <p className="mt-3 text-sm text-[#0e6b4a]">{t("ph.hh.paidLast", { month: monthName(lang, last), amount: formatINR(prevPaid.amountPaise) })}</p>}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">{t("ph.hh.tip")}</p>
        </>
      )}
      {hidden.length > 0 && (
        <section className="mt-6">
          <SectionTitle>{t("ph.hh.stopped")}</SectionTitle>
          <ul className="flex flex-col gap-1">
            {hidden.map((h) => (
              <li key={h._id}>
                <Link href={`/personal/household?item=${h._id}`} className="flex items-center gap-3 rounded-xl px-1 py-1.5 opacity-70 hover:bg-muted/50">
                  <HhIcon kind={h.kind} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{h.name}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function usualLine(t: T, h: RawHousehold) {
  if (h.pricing === "month") return t("ph.hh.monthly", { amount: formatINR(h.ratePaise, { decimals: false }) });
  const rate = t("ph.hh.rate", { amount: formatINR(h.ratePaise), unit: unitName(t, h.unit) });
  return h.qty > 0 ? `${t("ph.hh.usualDay", { qty: fmtQty(h.qty), unit: unitName(t, h.unit) })} · ${rate}` : `${t("ph.hh.onlyMarked")} · ${rate}`;
}

/* ------------------------------------------------------------------ one item: the calendar */

function ItemView({ h, book, month, today, entryIds }: { h: RawHousehold; book: BookData; month: string; today: string; entryIds: Set<string> }) {
  const t = useT();
  const lang = useLang();
  const [day, setDay] = useState<string | null>(null);
  const isThisMonth = month === today.slice(0, 7);
  const full = monthBill(h, month);
  const soFar = isThisMonth ? monthBill(h, month, today) : full;
  const paid = paidFor(h, month, entryIds);
  const dim = daysInMonth(month);
  const lead = weekdayOf(`${month}-01`);
  const weekdays = useMemo(() => {
    const f = new Intl.DateTimeFormat(`${lang}-IN`, { weekday: "narrow", timeZone: "UTC" });
    // 4 Jan 2026 was a Sunday
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2026, 0, 4 + i))));
  }, [lang]);
  const changedDays = Object.keys(h.days)
    .filter((d) => d.startsWith(month) && h.days[d] !== usualOn(h, d))
    .sort();
  const shareText = [
    `${h.name} — ${monthName(lang, month)}`,
    billLine(t, h, full),
    changedDays.length ? `${t("ph.hh.changedDays")}: ${changedDays.map((d) => `${Number(d.slice(8))} (${fmtQty(h.days[d])})`).join(", ")}` : null,
    `${t("ph.hh.total")}: ${formatINR(full.amountPaise)}`,
  ]
    .filter(Boolean)
    .join("\n");
  const goMonth = (n: number) => pushQuery({ month: shiftMonth(month, n) === today.slice(0, 7) ? null : shiftMonth(month, n) });

  return (
    <>
      <Link href="/personal/household" className="-mt-1 mb-1.5 inline-flex min-h-11 items-center gap-1 pr-3 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" /> {t("ph.hh.title")}
      </Link>
      <div className="mb-4 flex items-center gap-3">
        <HhIcon kind={h.kind} size="md" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight">{h.name}</h1>
          <p className="truncate text-sm text-muted-foreground">{usualLine(t, h)}</p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <HouseholdDialog book={book} today={today} item={h} />
        <MoreMenu
          items={[
            {
              key: "archive",
              label: h.isArchived ? t("ph.hh.restart") : t("ph.hh.stop"),
              icon: h.isArchived ? <ArchiveRestore /> : <Archive />,
              action: (<ActionButton mutate={localMutate} path={`/me/personal/household/${h._id}`} method="PATCH" body={{ isArchived: !h.isArchived }} successMessage={t("ph.settings.saved")}>
          {h.isArchived ? t("ph.hh.restart") : t("ph.hh.stop")}
        </ActionButton>),
            },
            {
              key: "remove",
              label: t("ph.settings.remove"),
              icon: <Trash2 />,
              destructive: true,
              action: (<ActionButton mutate={localMutate} path={`/me/personal/household/${h._id}`} method="DELETE" className="text-destructive" redirectTo="/personal/household" successMessage={t("ph.settings.removed")} confirm={{ title: t("ph.hh.removeTitle"), description: t("ph.hh.removeDesc"), destructive: true, confirmLabel: t("ph.settings.remove") }}>
          {t("ph.settings.remove")}
        </ActionButton>),
            },
          ]}
        />
      </div>

      {/* the month fits on one screen: a compact calendar, with the bill beside it on a computer */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,30rem)_minmax(0,24rem)] lg:items-start">
      <Card>
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" onClick={() => goMonth(-1)} aria-label={t("ph.prevMonth")} className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
            <ChevronLeft />
          </button>
          <p className="font-bold">{monthName(lang, month)}</p>
          {isThisMonth ? (
            <span className="size-9" />
          ) : (
            <button type="button" onClick={() => goMonth(1)} aria-label={t("ph.nextMonth")} className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
              <ChevronRight />
            </button>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={monthName(lang, month)}>
          {weekdays.map((w, i) => (
            <span key={i} className="pb-1 text-xs font-bold text-muted-foreground">
              {w}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: dim }, (_, i) => {
            const date = `${month}-${pad(i + 1)}`;
            const before = date < h.startDate;
            const future = date > today;
            const q = qtyOn(h, date);
            const usual = usualOn(h, date);
            const set = h.days[date] !== undefined && h.days[date] !== usual;
            return (
              <button
                key={date}
                type="button"
                disabled={before || h.isArchived}
                onClick={() => setDay(date)}
                aria-label={`${formatDate(date)}: ${fmtQty(q)} ${unitName(t, h.unit)}`}
                className={cn(
                  "flex h-12 flex-col items-center justify-center rounded-xl text-[0.9375rem] ring-1 ring-border transition-colors sm:h-14",
                  before ? "opacity-30" : "hover:bg-muted active:scale-95",
                  future && !set && "opacity-60",
                  date === today && "ring-2 ring-primary",
                  set && q === 0 && "bg-rose-500/12 text-rose-700 ring-rose-500/30 dark:text-rose-300",
                  set && q > 0 && "bg-sky-500/12 text-sky-800 ring-sky-500/30 dark:text-sky-200",
                  !set && q > 0 && !before && "bg-emerald-500/8",
                )}
              >
                <span className="font-semibold leading-none">{i + 1}</span>
                <span className="mt-0.5 text-xs leading-none">{before ? "" : q === 0 ? (usual === 0 && !set ? "·" : <X className="size-3" />) : h.pricing === "month" ? <Check className="size-3" /> : fmtQty(q)}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-emerald-500/40" /> {t("ph.hh.legendUsual")}</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-sky-500/50" /> {t("ph.hh.legendMore")}</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-rose-500/50" /> {t("ph.hh.legendNone")}</span>
        </p>
      </Card>

      <Card>
        <SectionTitle>{t("ph.hh.bill")}</SectionTitle>
        <p className="text-sm text-muted-foreground">{billLine(t, h, full)}</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div>
            <Money paise={full.amountPaise} className="text-2xl font-extrabold" />
            {isThisMonth && <p className="text-xs text-muted-foreground">{t("ph.hh.tillToday", { amount: formatINR(soFar.amountPaise) })}</p>}
          </div>
          <WhatsAppButton text={shareText} label={t("ph.hh.share")} />
        </div>
        {paid ? (
          <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-success">
            <CheckCircle2 className="size-4" /> {t("ph.hh.paidOn", { amount: formatINR(paid.amountPaise), date: formatDate(paid.date) })}
          </p>
        ) : (
          full.amountPaise > 0 && !h.isArchived && <PayDialog h={h} book={book} month={month} amountPaise={full.amountPaise} today={today} />
        )}
      </Card>
      </div>

      {day && <DayDialog h={h} date={day} onClose={() => setDay(null)} />}
    </>
  );
}

function billLine(t: T, h: RawHousehold, b: ReturnType<typeof monthBill>) {
  if (h.pricing === "month") {
    const base = t("ph.hh.monthlyFor", { amount: formatINR(h.ratePaise), days: b.counted });
    return h.cutPerLeavePaise && b.leaves ? `${base} − ${t("ph.hh.leaves", { n: b.leaves, amount: formatINR(h.cutPerLeavePaise) })}` : b.leaves ? `${base} · ${t("ph.hh.leavesNoCut", { n: b.leaves })}` : base;
  }
  return `${fmtQty(b.units)} ${unitName(t, h.unit)} × ${formatINR(h.ratePaise)}`;
}

/* ------------------------------------------------------------------ a day */

function DayDialog({ h, date, onClose }: { h: RawHousehold; date: string; onClose: () => void }) {
  const t = useT();
  const [pending, start] = useTransition();
  const usual = usualOn(h, date);
  const now = qtyOn(h, date);
  const step = h.unit === "litre" ? 0.5 : 1;
  const [custom, setCustom] = useState(fmtQty(now));
  const save = (qty: number | null) =>
    start(async () => {
      const res = await localMutate({ path: `/me/personal/household/${h._id}/days`, body: { dates: [date], qty } });
      if (!res.ok) return void toast.error(res.error);
      onClose();
    });
  const monthly = h.pricing === "month";
  return (
    <FormDialog trigger={null} open onOpenChange={(o) => !o && onClose()} title={`${h.name} · ${formatDate(date)}`} description={t("ph.hh.dayUsual", { qty: fmtQty(usual), unit: unitName(t, h.unit) })} icon={<KindIcon kind={h.kind} />} tone={KIND[h.kind].tone}>
      <div className="grid grid-cols-1 gap-3">
        {monthly ? (
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant={now > 0 ? "default" : "outline"} disabled={pending} onClick={() => save(1)}>
              <Check /> {t("ph.hh.came")}
            </Button>
            <Button size="lg" variant={now === 0 ? "destructive" : "outline"} disabled={pending} onClick={() => save(0)}>
              <X /> {t("ph.hh.leave")}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-3">
              <Button size="icon" variant="outline" aria-label={t("ph.hh.less")} onClick={() => setCustom(fmtQty(Math.max(0, (Number(custom) || 0) - step)))}>
                <Minus />
              </Button>
              <Input inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} className="h-12 w-24 text-center text-xl font-bold" aria-label={unitName(t, h.unit)} />
              <Button size="icon" variant="outline" aria-label={t("ph.hh.more")} onClick={() => setCustom(fmtQty((Number(custom) || 0) + step))}>
                <Plus />
              </Button>
            </div>
            <p className="-mt-1 text-center text-xs text-muted-foreground">{unitName(t, h.unit)}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" variant="outline" disabled={pending} onClick={() => save(0)}>
                <X /> {t("ph.hh.none")}
              </Button>
              <Button
                size="lg"
                disabled={pending}
                onClick={() => {
                  const q = Number(custom);
                  if (!Number.isFinite(q) || q < 0 || q > 100) return void toast.error(t("phOff.msg.vHhQty"));
                  save(Math.round(q * 100) / 100);
                }}
              >
                <Check /> {t("common.save")}
              </Button>
            </div>
          </>
        )}
        {h.days[date] !== undefined && (
          <Button variant="ghost" disabled={pending} onClick={() => save(null)}>
            <RotateCcw /> {t("ph.hh.backToUsual")}
          </Button>
        )}
      </div>
    </FormDialog>
  );
}

function KindIcon({ kind }: { kind: HouseholdKind }) {
  const I = KIND[kind].icon;
  return <I />;
}

/* ------------------------------------------------------------------ paying the month */

function PayDialog({ h, book, month, amountPaise, today }: { h: RawHousehold; book: BookData; month: string; amountPaise: number; today: string }) {
  const t = useT();
  const lang = useLang();
  return (
    <FormDialog trigger={<><IndianRupee /> {t("ph.hh.pay", { amount: formatINR(amountPaise) })}</>} triggerClassName="mt-3 w-full" title={t("ph.hh.payTitle", { name: h.name, month: monthName(lang, month) })} description={t("ph.hh.payDesc")} icon={<IndianRupee />} tone="emerald" openParam="pay">
      <PayForm h={h} book={book} month={month} amountPaise={amountPaise} today={today} />
    </FormDialog>
  );
}

function PayForm({ h, book, month, amountPaise, today }: { h: RawHousehold; book: BookData; month: string; amountPaise: number; today: string }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(paiseToRupeeInput(amountPaise));
  const [date, setDate] = useState(today);
  const wallets = book.wallets.filter((w) => !w.isArchived);
  const [walletId, setWalletId] = useState(h.walletId ?? wallets.find((w) => w.isDefault)?._id ?? wallets[0]?._id ?? "");
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const a = optionalRupees.safeParse(amount);
        if (!a.success || !a.data) return setError(t("phOff.msg.vAmount"));
        start(async () => {
          const res = await localMutate({ path: `/me/personal/household/${h._id}/pay`, body: { month, amount: a.data, date, walletId } });
          if (!res.ok) return setError(res.error);
          toast.success(t("ph.hh.paidToast"));
          close();
        });
      }}
    >
      <FormError message={error} />
      <Field label={t("ph.hh.amountPaid")} htmlFor="hh-amt">
        <Input id="hh-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label={t("ph.hh.payDate")} htmlFor="hh-date">
        <Input id="hh-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label={t("ph.passbook.wallet")} htmlFor="hh-wallet">
        <NativeSelect id="hh-wallet" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
          {wallets.map((w) => (
            <option key={w._id} value={w._id}>
              {walletName(t, w)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("ph.hh.markPaid")}
      </SubmitButton>
    </form>
  );
}

/* ------------------------------------------------------------------ add / edit */

export function HouseholdDialog({ book, today, item }: { book: BookData; today: string; item?: RawHousehold }) {
  const t = useT();
  return (
    <FormDialog
      trigger={item ? <><Pencil /> {t("ph.hh.edit")}</> : <><Plus /> {t("ph.hh.add")}</>}
      triggerVariant={item ? "outline" : "default"}
      triggerSize="sm"
      title={item ? t("ph.hh.edit") : t("ph.hh.add")}
      description={t("ph.hh.formDesc")}
      icon={<Milk />}
      tone="sky"
      openParam={item ? "edit" : "new"}
    >
      <HouseholdForm book={book} today={today} item={item} />
    </FormDialog>
  );
}

function HouseholdForm({ book, today, item }: { book: BookData; today: string; item?: RawHousehold }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const expense = book.categories.filter((k) => k.kind === "expense" && (!k.isArchived || k._id === item?.categoryId));
  const catFor = (kind: HouseholdKind) => expense.find((k) => k.key === KIND[kind].category)?._id ?? expense[0]?._id ?? "";
  const [kind, setKind] = useState<HouseholdKind>(item?.kind ?? "milk");
  const [name, setName] = useState(item?.name ?? t("ph.hh.kinds.milk"));
  const [unit, setUnit] = useState<HouseholdUnit>(item?.unit ?? "litre");
  const [pricing, setPricing] = useState<"unit" | "month">(item?.pricing ?? "unit");
  const [qty, setQty] = useState(item ? fmtQty(item.qty) : "1");
  const [rate, setRate] = useState(item ? paiseToRupeeInput(item.ratePaise) : "");
  const [cut, setCut] = useState(item?.cutPerLeavePaise ? paiseToRupeeInput(item.cutPerLeavePaise) : "");
  const [offDays, setOffDays] = useState<number[]>(item?.offDays ?? []);
  const [startDate, setStartDate] = useState(item?.startDate ?? `${today.slice(0, 7)}-01`);
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? catFor("milk"));
  const weekdays = useMemo(() => {
    const f = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2026, 0, 4 + i))));
  }, []);
  const pick = (k: HouseholdKind) => {
    setKind(k);
    if (item) return;
    const d = KIND[k];
    setName(t(`ph.hh.kinds.${k}` as Key));
    setUnit(d.unit);
    setPricing(d.pricing);
    setQty(String(d.qty));
    setOffDays(k === "maid" ? [0] : []);
    setCategoryId(catFor(k));
  };
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const r = optionalRupees.safeParse(rate);
        const c = optionalRupees.safeParse(cut);
        const q = Number(qty);
        if (!name.trim()) return setError(t("ph.settings.vName"));
        if (!r.success || !r.data) return setError(t("ph.hh.vRate"));
        if (!c.success) return setError(c.error.issues[0].message);
        if (!Number.isFinite(q) || q < 0 || q > 100) return setError(t("phOff.msg.vHhQty"));
        if (!categoryId) return setError(t("phOff.msg.vCategory"));
        const body = { name: name.trim(), kind, unit: pricing === "month" ? "visit" : unit, pricing, qty: pricing === "month" ? 1 : Math.round(q * 100) / 100, rate: r.data, cutPerLeave: pricing === "month" ? c.data || "0" : "0", offDays, startDate, categoryId };
        start(async () => {
          setError(null);
          const res = await localMutate(item ? { path: `/me/personal/household/${item._id}`, method: "PATCH", body } : { path: "/me/personal/household", body });
          if (!res.ok) return setError(res.error);
          toast.success(t("ph.settings.saved"));
          close();
          const id = (res.data as { item?: { _id: string } })?.item?._id;
          if (!item && id) pushQuery({ item: id });
        });
      }}
    >
      <FormError message={error} />
      {!item && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t("ph.hh.what")}</legend>
          <ChoicePills label={t("ph.hh.what")} value={kind} onChange={pick} options={HOUSEHOLD_KINDS.map((k) => ({ value: k, label: t(`ph.hh.kinds.${k}` as Key), icon: <KindIcon kind={k} /> }))} />
        </fieldset>
      )}
      <Field label={t("ph.settings.name")} htmlFor="hh-name">
        <Input id="hh-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t("ph.hh.howPaid")}</legend>
        <ChoicePills label={t("ph.hh.howPaid")} value={pricing} onChange={setPricing} options={[{ value: "unit" as const, label: t("ph.hh.perUnit") }, { value: "month" as const, label: t("ph.hh.perMonth") }]} />
      </fieldset>
      {pricing === "unit" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("ph.hh.unit")} htmlFor="hh-unit">
              <NativeSelect id="hh-unit" value={unit} onChange={(e) => setUnit(e.target.value as HouseholdUnit)}>
                {HOUSEHOLD_UNITS.filter((u) => u !== "visit").map((u) => (
                  <option key={u} value={u}>
                    {unitName(t, u)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("ph.hh.ratePer", { unit: unitName(t, unit) })} htmlFor="hh-rate">
              <Input id="hh-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="64" />
            </Field>
          </div>
          <Field label={t("ph.hh.usualQty")} htmlFor="hh-qty" hint={t("ph.hh.usualQtyHint")}>
            <Input id="hh-qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("ph.hh.monthlyAmount")} htmlFor="hh-rate">
            <Input id="hh-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="3000" />
          </Field>
          <Field label={t("ph.hh.cut")} htmlFor="hh-cut" hint={t("ph.hh.cutHint")}>
            <Input id="hh-cut" inputMode="decimal" value={cut} onChange={(e) => setCut(e.target.value)} placeholder="0" />
          </Field>
        </div>
      )}
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t("ph.hh.offDays")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {weekdays.map((w, i) => (
            <button key={i} type="button" aria-pressed={offDays.includes(i)} onClick={() => setOffDays(offDays.includes(i) ? offDays.filter((d) => d !== i) : [...offDays, i])} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-foreground/10", offDays.includes(i) ? "bg-rose-500/15 text-rose-700 ring-rose-500/30 dark:text-rose-300" : "bg-card")}>
              {w}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("ph.hh.from")} htmlFor="hh-start">
          <Input id="hh-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label={t("ph.hh.category")} htmlFor="hh-cat">
          <NativeSelect id="hh-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {expense.map((k) => (
              <option key={k._id} value={k._id}>
                {categoryName(t, k)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}
