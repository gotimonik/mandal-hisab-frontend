"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, Flag, PartyPopper, Pencil, PiggyBank, Plus, Trophy } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { IconChip } from "@/components/app/bits";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { ChoicePills, SubmitButton } from "@/components/app/form-bits";
import { ActionButton } from "@/components/app/action-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import type { Key, T } from "@/i18n/core";
import { formatDate, formatINR, paiseToRupeeInput } from "@/lib/format";
import { optionalRupees, rupeesOrZero } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { NewEntryDialog, type Book } from "./entry-dialog";
import { walletName, type PWalletWithBalance } from "./types";
import { localMutate } from "./offline/store";
import { OfflineGate } from "./offline/personal-offline";
import { useLocal } from "./offline/ui";

/**
 * Savings goals: a goal is a wallet with a target ("Diwali: ₹20,000 by October"). Money moved
 * into it counts towards the goal, so the hisab stays one hisab — the goal's money is still the
 * person's, just set aside. Shows how much is left and how much to put away each month to get
 * there on time. Works offline like the rest of the book.
 */

const IDEAS = ["diwali", "school", "trip", "gold", "phone", "emergency", "wedding"] as const;

/** months from today to the goal's date (at least 1), or null with no date */
function monthsLeft(today: string, by: string | null) {
  if (!by) return null;
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = by.split("-").map(Number);
  const n = (y2 - y1) * 12 + (m2 - m1) + (d2 >= d1 ? 0 : -1);
  return by < today ? 0 : Math.max(1, n + (d2 >= d1 ? 0 : 1));
}

export function goalStatus(w: PWalletWithBalance, today: string) {
  const target = w.goal?.targetPaise ?? 0;
  const saved = Math.max(0, w.balancePaise);
  const left = Math.max(0, target - saved);
  const months = monthsLeft(today, w.goal?.by ?? null);
  return {
    target,
    saved,
    left,
    pct: target ? Math.min(100, Math.round((saved / target) * 100)) : 0,
    done: target > 0 && saved >= target,
    months,
    late: !!w.goal?.by && w.goal.by < today && saved < target,
    perMonth: months && left ? Math.ceil(left / months / 100) * 100 : null,
  };
}

export function GoalsPage() {
  return (
    <OfflineGate>
      <Goals />
    </OfflineGate>
  );
}

function Goals() {
  const t = useT();
  const { wallets, forms, today } = useLocal();
  const goals = wallets.filter((w) => w.goal && !w.isArchived);
  const done = goals.filter((w) => goalStatus(w, today).done);
  const going = goals.filter((w) => !goalStatus(w, today).done);
  const saved = goals.reduce((s, w) => s + Math.max(0, w.balancePaise), 0);
  const target = goals.reduce((s, w) => s + (w.goal?.targetPaise ?? 0), 0);
  return (
    <>
      <PageHeader title={t("ph.goal.title")} description={t("ph.goal.desc")} actions={goals.length > 0 ? <GoalDialog /> : null} />
      {goals.length === 0 ? (
        <EmptyState icon={<PiggyBank />} title={t("ph.goal.emptyTitle")} description={t("ph.goal.emptyDesc")} action={<GoalDialog />} />
      ) : (
        <div className="flex flex-col gap-3">
          <section className="bg-hero flex items-center gap-4 rounded-3xl p-4 text-white shadow-lg shadow-indigo-950/20">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <PiggyBank className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-white/80">{t("ph.goal.allSaved")}</span>
              <Money paise={saved} className="block text-2xl font-extrabold" />
              <span className="block text-xs text-white/80">{t("ph.goal.ofAll", { amount: formatINR(target, { decimals: false }), n: goals.length })}</span>
            </span>
          </section>
          {going.map((w) => (
            <GoalCard key={w._id} w={w} book={forms} today={today} />
          ))}
          {done.length > 0 && <p className="mt-2 text-sm font-semibold text-muted-foreground">{t("ph.goal.reached")}</p>}
          {done.map((w) => (
            <GoalCard key={w._id} w={w} book={forms} today={today} />
          ))}
        </div>
      )}
    </>
  );
}

function planLine(t: T, st: ReturnType<typeof goalStatus>, by: string | null) {
  if (st.done) return t("ph.goal.doneLine");
  if (st.late) return t("ph.goal.lateLine", { date: formatDate(by!) });
  if (st.perMonth && st.months) return t("ph.goal.perMonth", { amount: formatINR(st.perMonth, { decimals: false }), n: st.months, date: formatDate(by!) });
  return t("ph.goal.noDate");
}

export function GoalCard({ w, book, today, compact = false }: { w: PWalletWithBalance; book: Book; today: string; compact?: boolean }) {
  const t = useT();
  const st = goalStatus(w, today);
  const [adding, setAdding] = useState(false);
  return (
    <section className={cn("rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]", st.done && "ring-emerald-500/30")}>
      <div className="flex items-start gap-3">
        <IconChip tone={st.done ? "emerald" : "violet"}>{st.done ? <Trophy /> : <Flag />}</IconChip>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{walletName(t, w)}</p>
          <p className="text-xs text-muted-foreground">{w.goal?.by ? t("ph.goal.by", { date: formatDate(w.goal.by) }) : t("ph.goal.anyTime")}</p>
        </div>
        <span className="shrink-0 text-right">
          <Money paise={st.saved} className="block font-bold" />
          <span className="text-[11px] text-muted-foreground">{t("ph.goal.of", { amount: formatINR(st.target, { decimals: false }) })}</span>
        </span>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={st.pct} aria-valuemin={0} aria-valuemax={100} aria-label={w.name}>
        <div className={cn("h-full rounded-full transition-all", st.done ? "bg-emerald-500" : st.late ? "bg-amber-500" : "bg-violet-500")} style={{ width: `${Math.max(st.pct, st.saved > 0 ? 3 : 0)}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
        <span className={cn("font-semibold", st.done ? "text-success" : "text-foreground")}>{st.done ? <span className="inline-flex items-center gap-1"><PartyPopper className="size-3.5" /> {t("ph.goal.done")}</span> : t("ph.goal.left", { amount: formatINR(st.left), pct: st.pct })}</span>
        <span className={cn("text-muted-foreground", st.late && "text-amber-700")}>{planLine(t, st, w.goal?.by ?? null)}</span>
      </div>
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!st.done && (
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus /> {t("ph.goal.add")}
            </Button>
          )}
          <GoalDialog item={w} />
          <ActionButton
            mutate={localMutate}
            path={`/me/personal/wallets/${w._id}`}
            method="PATCH"
            body={{ goal: null }}
            size="xs"
            variant="ghost"
            className="ml-auto text-muted-foreground"
            successMessage={t("ph.goal.offDone")}
            confirm={{ title: t("ph.goal.offTitle", { name: w.name }), description: t("ph.goal.offDesc"), confirmLabel: t("ph.goal.off") }}
          >
            {t("ph.goal.off")}
          </ActionButton>
          <NewEntryDialog book={book} type={adding ? "transfer" : null} onClose={() => setAdding(false)} defaults={{ toWalletId: w._id, note: t("ph.goal.addNote", { name: w.name }), amount: st.perMonth ? paiseToRupeeInput(Math.min(st.perMonth, st.left)) : undefined }} />
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ add / edit */

function GoalDialog({ item }: { item?: PWalletWithBalance }) {
  const t = useT();
  return (
    <FormDialog
      trigger={item ? <><Pencil /> {t("ph.goal.edit")}</> : <><Plus /> {t("ph.goal.new")}</>}
      triggerVariant={item ? "ghost" : "default"}
      triggerSize={item ? "xs" : "sm"}
      title={item ? t("ph.goal.edit") : t("ph.goal.new")}
      description={t("ph.goal.formDesc")}
      icon={<PiggyBank />}
      tone="violet"
      openParam={item ? `goal-${item._id}` : "new"}
    >
      <GoalForm item={item} />
    </FormDialog>
  );
}

function GoalForm({ item }: { item?: PWalletWithBalance }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [target, setTarget] = useState(item?.goal ? paiseToRupeeInput(item.goal.targetPaise) : "");
  const [by, setBy] = useState(item?.goal?.by ?? "");
  const [start0, setStart0] = useState("");
  const [idea, setIdea] = useState<string>("");
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const tg = optionalRupees.safeParse(target);
        const op = rupeesOrZero.safeParse(start0 || "0");
        if (!name.trim()) return setError(t("ph.settings.vName"));
        if (!tg.success || !tg.data) return setError(t("phOff.msg.vGoal"));
        if (!op.success) return setError(op.error.issues[0].message);
        const goal = { target: tg.data, by: by || null };
        start(async () => {
          setError(null);
          const res = await localMutate(item ? { path: `/me/personal/wallets/${item._id}`, method: "PATCH", body: { name: name.trim(), goal } } : { path: "/me/personal/wallets", body: { name: name.trim(), kind: "other", openingBalance: op.data, goal } });
          if (!res.ok) return setError(res.error);
          toast.success(t("ph.settings.saved"));
          close();
        });
      }}
    >
      <FormError message={error} />
      {!item && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t("ph.goal.what")}</legend>
          <ChoicePills
            label={t("ph.goal.what")}
            value={idea}
            onChange={(k: string) => {
              setIdea(k);
              setName(t(`ph.goal.ideas.${k}` as Key));
            }}
            options={IDEAS.map((k) => ({ value: k, label: t(`ph.goal.ideas.${k}` as Key) }))}
          />
        </fieldset>
      )}
      <Field label={t("ph.goal.name")} htmlFor="g-name">
        <Input id="g-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("ph.goal.namePh")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("ph.goal.target")} htmlFor="g-target">
          <Input id="g-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="20000" className="font-semibold tabular-nums" />
        </Field>
        <Field label={t("ph.goal.byLabel")} htmlFor="g-by" hint={t("ph.goal.byHint")}>
          <Input id="g-by" type="date" value={by} onChange={(e) => setBy(e.target.value)} />
        </Field>
      </div>
      {!item && (
        <Field label={t("ph.goal.already")} htmlFor="g-start" hint={t("ph.goal.alreadyHint")}>
          <Input id="g-start" inputMode="decimal" value={start0} onChange={(e) => setStart0(e.target.value)} placeholder="0" />
        </Field>
      )}
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}
