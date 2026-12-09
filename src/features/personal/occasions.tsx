"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarRange, CheckCircle2, Gift, GraduationCap, Heart, Pencil, Plane, Plus, Sparkles, Sun, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { IconChip } from "@/components/app/bits";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { ChoicePills, SubmitButton } from "@/components/app/form-bits";
import { ActionButton } from "@/components/app/action-button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import type { Key, T } from "@/i18n/core";
import { formatDate, formatINR, paiseToRupeeInput } from "@/lib/format";
import { optionalRupees } from "@/lib/schemas";
import type { Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { categoryName } from "./types";
import { occasionStatus, type BookData, type RawEntry, type RawOccasion } from "./offline/model";
import { localMutate } from "./offline/store";
import { OfflineGate } from "./offline/personal-offline";
import { useLocal } from "./offline/ui";

/**
 * Occasion budgets: Diwali, Navratri, Uttarayan, a wedding, a trip, school fees season. A budget
 * for the days it runs, what has gone so far, and how that compares with last time — by the same
 * day too. Works offline: the spending is added up on the phone from the entries.
 */

const KINDS = ["diwali", "navratri", "uttarayan", "wedding", "trip", "school", "other"] as const;
const LOOK: Record<RawOccasion["kind"], { icon: typeof Gift; tone: Tone }> = {
  diwali: { icon: Sparkles, tone: "amber" },
  navratri: { icon: Sparkles, tone: "pink" },
  uttarayan: { icon: Sun, tone: "sky" },
  wedding: { icon: Heart, tone: "rose" },
  trip: { icon: Plane, tone: "indigo" },
  school: { icon: GraduationCap, tone: "emerald" },
  other: { icon: Gift, tone: "violet" },
};

export function OccasionIcon({ kind, size = "sm" }: { kind: RawOccasion["kind"]; size?: "sm" | "md" }) {
  const l = LOOK[kind];
  return (
    <IconChip tone={l.tone} size={size}>
      <l.icon />
    </IconChip>
  );
}

export function OccasionsPage() {
  return (
    <OfflineGate>
      <Occasions />
    </OfflineGate>
  );
}

function Occasions() {
  const t = useT();
  const { book, entries, today } = useLocal();
  const list = book.occasions ?? [];
  const on = list.filter((o) => o.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  const past = list.filter((o) => o.to < today);
  return (
    <>
      <PageHeader title={t("ph.oc.title")} description={t("ph.oc.desc")} actions={<OccasionDialog book={book} today={today} />} />
      {list.length === 0 ? (
        <EmptyState icon={<Sparkles />} title={t("ph.oc.emptyTitle")} description={t("ph.oc.emptyDesc")} action={<OccasionDialog book={book} today={today} />} />
      ) : (
        <div className="flex flex-col gap-3">
          {on.map((o) => (
            <OccasionCard key={o._id} o={o} book={book} entries={entries} today={today} />
          ))}
          {past.length > 0 && <p className="mt-3 text-sm font-semibold text-muted-foreground">{t("ph.oc.past")}</p>}
          {past.map((o) => (
            <OccasionCard key={o._id} o={o} book={book} entries={entries} today={today} />
          ))}
        </div>
      )}
    </>
  );
}

function compareLine(t: T, st: ReturnType<typeof occasionStatus>) {
  if (!st.lastPaise) return t("ph.oc.noLast");
  if (st.state === "on" && st.lastByNowPaise !== null) {
    const d = st.spentPaise - st.lastByNowPaise;
    return d === 0 ? t("ph.oc.sameByNow", { amount: formatINR(st.lastByNowPaise) }) : d > 0 ? t("ph.oc.moreByNow", { amount: formatINR(d), last: formatINR(st.lastByNowPaise) }) : t("ph.oc.lessByNow", { amount: formatINR(-d), last: formatINR(st.lastByNowPaise) });
  }
  return t("ph.oc.lastTime", { amount: formatINR(st.lastPaise) });
}

export function OccasionCard({ o, book, entries, today, compact = false }: { o: RawOccasion; book: BookData; entries: RawEntry[]; today: string; compact?: boolean }) {
  const t = useT();
  const st = occasionStatus(o, entries, today);
  const pct = Math.min(100, Math.round((st.spentPaise / o.budgetPaise) * 100));
  const over = st.leftPaise < 0;
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">
      <div className="flex items-start gap-3">
        <OccasionIcon kind={o.kind} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{o.name}</p>
          <p className="text-xs text-muted-foreground">
            {formatDate(o.from)} – {formatDate(o.to)}
            {st.state === "upcoming" && ` · ${t("ph.oc.inDays", { n: st.daysToGo ?? 0 })}`}
            {st.state === "done" && ` · ${t("ph.oc.over")}`}
          </p>
        </div>
        <span className="shrink-0 text-right">
          <Money paise={st.spentPaise} className="block font-bold" />
          <span className="text-[11px] text-muted-foreground">{t("ph.oc.ofBudget", { amount: formatINR(o.budgetPaise, { decimals: false }) })}</span>
        </span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={o.name}>
        <div className={cn("h-full rounded-full transition-all", over ? "bg-destructive" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
        <span className={cn("font-semibold", over ? "text-destructive" : "text-success")}>{over ? t("ph.oc.overBy", { amount: formatINR(-st.leftPaise) }) : t("ph.oc.left", { amount: formatINR(st.leftPaise) })}</span>
        <span className="text-muted-foreground">{compareLine(t, st)}</span>
      </div>
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {o.categoryIds.length > 0 && (
            <p className="mr-auto truncate text-[11px] text-muted-foreground">
              {o.categoryIds
                .map((id) => book.categories.find((k) => k._id === id))
                .filter(Boolean)
                .map((k) => categoryName(t, k!))
                .join(", ")}
            </p>
          )}
          <OccasionDialog book={book} today={today} item={o} />
          <ActionButton mutate={localMutate} path={`/me/personal/occasions/${o._id}`} method="DELETE" size="xs" variant="ghost" className="text-destructive" successMessage={t("ph.settings.removed")} confirm={{ title: t("ph.oc.removeTitle", { name: o.name }), description: t("ph.oc.removeDesc"), destructive: true, confirmLabel: t("ph.settings.remove") }}>
            <Trash2 /> {t("ph.settings.remove")}
          </ActionButton>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ add / edit */

function OccasionDialog({ book, today, item }: { book: BookData; today: string; item?: RawOccasion }) {
  const t = useT();
  return (
    <FormDialog
      trigger={item ? <><Pencil /> {t("ph.oc.edit")}</> : <><Plus /> {t("ph.oc.add")}</>}
      triggerVariant={item ? "ghost" : "default"}
      triggerSize={item ? "xs" : "sm"}
      title={item ? t("ph.oc.edit") : t("ph.oc.add")}
      description={t("ph.oc.formDesc")}
      icon={<CalendarRange />}
      tone="amber"
      openParam={item ? `edit-${item._id}` : "new"}
    >
      <OccasionForm book={book} today={today} item={item} />
    </FormDialog>
  );
}

function OccasionForm({ book, today, item }: { book: BookData; today: string; item?: RawOccasion }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<RawOccasion["kind"]>(item?.kind ?? "diwali");
  const [name, setName] = useState(item?.name ?? `${t("ph.oc.kinds.diwali")} ${today.slice(0, 4)}`);
  const [from, setFrom] = useState(item?.from ?? today);
  const [to, setTo] = useState(item?.to ?? today);
  const [budget, setBudget] = useState(item ? paiseToRupeeInput(item.budgetPaise) : "");
  const [cats, setCats] = useState<string[]>(item?.categoryIds ?? []);
  const [compare, setCompare] = useState(!!item?.compareFrom);
  const [cf, setCf] = useState(item?.compareFrom ?? "");
  const [ct, setCt] = useState(item?.compareTo ?? "");
  const expense = book.categories.filter((k) => k.kind === "expense" && (!k.isArchived || cats.includes(k._id)));
  const pick = (k: RawOccasion["kind"]) => {
    setKind(k);
    if (!item) setName(k === "other" ? "" : `${t(`ph.oc.kinds.${k}` as Key)} ${from.slice(0, 4)}`);
  };
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const b = optionalRupees.safeParse(budget);
        if (!name.trim()) return setError(t("ph.settings.vName"));
        if (!b.success || !b.data) return setError(t("ph.oc.vBudget"));
        if (to < from) return setError(t("phOff.msg.vOcDates"));
        if (compare && (!cf || !ct || ct < cf)) return setError(t("phOff.msg.vOcDates"));
        const body = { name: name.trim(), kind, from, to, budget: b.data, categoryIds: cats, compareFrom: compare ? cf : null, compareTo: compare ? ct : null };
        start(async () => {
          setError(null);
          const res = await localMutate(item ? { path: `/me/personal/occasions/${item._id}`, method: "PATCH", body } : { path: "/me/personal/occasions", body });
          if (!res.ok) return setError(res.error);
          toast.success(t("ph.settings.saved"));
          close();
        });
      }}
    >
      <FormError message={error} />
      {!item && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t("ph.oc.what")}</legend>
          <ChoicePills label={t("ph.oc.what")} value={kind} onChange={pick} options={KINDS.map((k) => ({ value: k, label: t(`ph.oc.kinds.${k}` as Key) }))} />
        </fieldset>
      )}
      <Field label={t("ph.settings.name")} htmlFor="oc-name">
        <Input id="oc-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("ph.oc.from")} htmlFor="oc-from">
          <Input id="oc-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label={t("ph.oc.to")} htmlFor="oc-to">
          <Input id="oc-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <Field label={t("ph.oc.budget")} htmlFor="oc-budget">
        <Input id="oc-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="15000" />
      </Field>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">{t("ph.oc.counts")}</legend>
        <p className="mb-1.5 text-xs text-muted-foreground">{t("ph.oc.countsHint")}</p>
        <div className="flex flex-wrap gap-1.5">
          {expense.map((k) => (
            <button key={k._id} type="button" aria-pressed={cats.includes(k._id)} onClick={() => setCats(cats.includes(k._id) ? cats.filter((x) => x !== k._id) : [...cats, k._id])} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-foreground/10", cats.includes(k._id) ? "bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-200" : "bg-card")}>
              {categoryName(t, k)}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="size-4 accent-primary" />
        {t("ph.oc.compareOwn")}
      </label>
      {compare ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("ph.oc.lastFrom")} htmlFor="oc-cf">
            <Input id="oc-cf" type="date" value={cf} onChange={(e) => setCf(e.target.value)} />
          </Field>
          <Field label={t("ph.oc.lastTo")} htmlFor="oc-ct">
            <Input id="oc-ct" type="date" value={ct} min={cf} onChange={(e) => setCt(e.target.value)} />
          </Field>
        </div>
      ) : (
        <p className="-mt-1 text-xs text-muted-foreground">{t("ph.oc.compareHint")}</p>
      )}
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}
