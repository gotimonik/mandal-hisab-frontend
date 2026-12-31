"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Briefcase, Car, CheckCircle2, Coins, GraduationCap, House, Landmark, Pencil, Plus, Trash2, TrendingDown, User } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { IconChip, SectionTitle } from "@/components/app/bits";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { ChoicePills, SubmitButton } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/native-select";
import { ActionButton } from "@/components/app/action-button";
import { Input } from "@/components/ui/input";
import { useLang, useT } from "@/i18n/client";
import { monthName, type Key, type T } from "@/i18n/core";
import { formatDate, formatINR, paiseToRupeeInput } from "@/lib/format";
import { optionalRupees } from "@/lib/schemas";
import type { Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { walletName } from "./types";
import { Card } from "./server-bits";
import { isJoined } from "./family-rules";
import { emiCovers, LOAN_KINDS, loanStatus, rateFor, whatIf, type LoanKind, type LoanStatus, type RawLoan } from "./offline/loans";
import { rupeesToPaise, type BookData } from "./offline/model";
import { localMutate } from "./offline/store";
import { OfflineGate } from "./offline/personal-offline";
import { useLocal } from "./offline/ui";

/**
 * Loans: what is left of each, when it ends, this month's EMI noted in one tap, and what paying a
 * little more would save. Works offline (the sums are in offline/loans.ts).
 */

const LOOK: Record<LoanKind, { icon: typeof House; tone: Tone }> = {
  home: { icon: House, tone: "indigo" },
  vehicle: { icon: Car, tone: "sky" },
  gold: { icon: Coins, tone: "amber" },
  personal: { icon: User, tone: "violet" },
  education: { icon: GraduationCap, tone: "emerald" },
  business: { icon: Briefcase, tone: "slate" },
  other: { icon: Landmark, tone: "slate" },
};
const rs = (p: number) => formatINR(Math.round(p / 100) * 100, { decimals: false });

/** 51 → "4 years 3 months" */
function howLong(t: T, months: number) {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? t(y === 1 ? "ploan.year1" : "ploan.years", { n: y }) : "", m || !y ? t(m === 1 ? "ploan.month1" : "ploan.months", { n: m }) : ""].filter(Boolean).join(" ");
}

export function LoansPage() {
  return (
    <OfflineGate>
      <Loans />
    </OfflineGate>
  );
}

function Loans() {
  const t = useT();
  const { book, entries, today } = useLocal();
  const ids = useMemo(() => new Set(entries.map((e) => e._id)), [entries]);
  const rows = useMemo(() => (book.loans ?? []).map((l) => ({ l, st: loanStatus(l, ids, today) })).sort((a, b) => Number(a.st.done) - Number(b.st.done)), [book.loans, ids, today]);
  const going = rows.filter((r) => !r.st.done);
  const left = going.reduce((a, r) => a + r.st.leftPaise, 0);
  const monthly = going.reduce((a, r) => a + (r.st.next?.paise ?? 0), 0);
  const joined = isJoined(book.family, book.user);
  const add = joined ? null : <LoanDialog book={book} today={today} />;
  return (
    <>
      <PageHeader title={t("ploan.title")} description={t("ploan.desc")} actions={rows.length ? add : null} />
      {rows.length === 0 ? (
        <EmptyState icon={<Landmark />} title={t("ploan.emptyTitle")} description={t("ploan.emptyDesc")} action={add} />
      ) : (
        <div className="flex flex-col gap-4">
          {going.length > 0 && (
            <section className="bg-hero rounded-3xl p-5">
              <p className="text-[0.9375rem] text-white/80">{t("ploan.totalLeft")}</p>
              <Money paise={Math.round(left / 100) * 100} short className="block text-[2.125rem] leading-tight font-extrabold" />
              <p className="mt-1 text-sm text-white/80">{t("ploan.eachMonth", { amount: rs(monthly) })}</p>
            </section>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {rows.map(({ l, st }) => (
              <LoanCard key={l._id} l={l} st={st} book={book} today={today} canEdit={!joined} />
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground">{t("ploan.guide")}</p>
        </div>
      )}
    </>
  );
}

function LoanCard({ l, st, book, today, canEdit }: { l: RawLoan; st: LoanStatus; book: BookData; today: string; canEdit: boolean }) {
  const t = useT();
  const lang = useLang();
  const look = LOOK[l.kind];
  const note = st.toNote;
  return (
    <Card>
      <div className="flex items-start gap-3">
        <IconChip tone={look.tone}>
          <look.icon />
        </IconChip>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.0625rem] font-extrabold">{l.name}</h2>
          <p className="text-[13px] text-muted-foreground">{t("ploan.rateLine", { rate: Math.round(l.rate * 100) / 100 })}</p>
        </div>
        <span className="shrink-0 text-right">
          <Money paise={Math.round(st.leftPaise / 100) * 100} short className="block text-xl font-extrabold" />
          <span className="text-[13px] text-muted-foreground">{t("ploan.left")}</span>
        </span>
      </div>

      {st.done ? (
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-3 font-semibold text-success">
          <CheckCircle2 className="size-5 shrink-0" /> {t("ploan.done")}
        </p>
      ) : (
        <>
          <dl className="mt-4 grid gap-2 text-[0.9375rem] [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:text-right [&_dd]:font-semibold [&_dt]:text-muted-foreground">
            {st.next && (
              <div>
                <dt>{t(l.emiPaise === null ? "ploan.nextInterest" : "ploan.nextEmi")}</dt>
                <dd>
                  {rs(st.next.paise)} · {formatDate(st.next.date)}
                </dd>
              </div>
            )}
            {st.ends && st.emisLeft !== null && (
              <div>
                <dt>{t("ploan.ends")}</dt>
                <dd>
                  {monthName(lang, st.ends.slice(0, 7))}
                  <span className="block text-[13px] font-normal text-muted-foreground">{howLong(t, st.emisLeft)}</span>
                </dd>
              </div>
            )}
            {st.interestPaise !== null && (
              <div>
                <dt>{t("ploan.interestLeft")}</dt>
                <dd>{rs(st.interestPaise)}</dd>
              </div>
            )}
          </dl>
          {l.emiPaise === null && <p className="mt-2 text-sm text-muted-foreground">{t("ploan.interestOnlyNote")}</p>}

          {canEdit && (
            <div className="mt-4 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
              {note && (
                <FormDialog trigger={<><CheckCircle2 /> {t("ploan.noteEmi", { month: monthName(lang, note.month).split(" ")[0] })}</>} triggerSize="lg" triggerClassName={cn("w-full")} title={t("ploan.noteTitle", { name: l.name })} description={t("ploan.noteDesc")} icon={<CheckCircle2 />} tone="emerald" openParam={`emi-${l._id}`}>
                  <PayForm l={l} book={book} today={today} pay={note} />
                </FormDialog>
              )}
              <FormDialog trigger={<><TrendingDown /> {t("ploan.extra")}</>} triggerVariant="outline" triggerSize="lg" triggerClassName={cn("w-full", !note && "min-[380px]:col-span-2")} title={t("ploan.extraTitle", { name: l.name })} description={t("ploan.extraDesc")} icon={<TrendingDown />} tone="indigo" openParam={`extra-${l._id}`}>
                <PayForm l={l} book={book} today={today} leftPaise={st.leftPaise} />
              </FormDialog>
            </div>
          )}
          {l.emiPaise !== null && <WhatIf l={l} leftPaise={st.leftPaise} emiPaise={l.emiPaise} />}
        </>
      )}

      {canEdit && (
        <div className="mt-3 -mb-2 flex justify-end gap-1 border-t border-border pt-2">
          <LoanDialog book={book} today={today} item={l} leftPaise={st.leftPaise} />
          <ActionButton mutate={localMutate} path={`/me/personal/loans/${l._id}`} method="DELETE" variant="ghost" className="text-destructive" successMessage={t("ph.settings.removed")} confirm={{ title: t("ploan.removeTitle", { name: l.name }), description: t("ploan.removeDesc"), destructive: true, confirmLabel: t("ph.settings.remove") }}>
            <Trash2 /> {t("ph.settings.remove")}
          </ActionButton>
        </div>
      )}
    </Card>
  );
}

/** "₹1,000 more each month: 1 year 2 months sooner, ₹18,400 saved." */
function WhatIf({ l, leftPaise, emiPaise }: { l: RawLoan; leftPaise: number; emiPaise: number }) {
  const t = useT();
  // round steps near 5%, 10% and 20% of the EMI
  const steps = useMemo(() => {
    const nice = (p: number) => {
      const size = 10 ** Math.floor(Math.log10(Math.max(100_00, p)));
      return [1, 2, 5, 10].map((x) => x * size).find((x) => x >= p) ?? size * 10;
    };
    return [...new Set([0.05, 0.1, 0.2].map((x) => nice(emiPaise * x)))];
  }, [emiPaise]);
  const [extra, setExtra] = useState(steps[0]);
  const r = whatIf(l, leftPaise, { monthly: extra });
  if (!r) return null;
  return (
    <div className="mt-4 rounded-2xl bg-muted/50 p-3">
      <SectionTitle>{t("ploan.whatIf")}</SectionTitle>
      <ChoicePills label={t("ploan.whatIf")} value={extra} onChange={setExtra} options={steps.map((s) => ({ value: s, label: `+${rs(s)}` }))} />
      <p className="mt-3 text-[0.9375rem]" aria-live="polite">
        {r.monthsSooner > 0 ? (
          <>
            {t("ploan.sooner", { time: howLong(t, r.monthsSooner) })} <b className="text-success">{t("ploan.saves", { amount: rs(r.savedPaise) })}</b>
          </>
        ) : (
          t("ploan.noGain")
        )}
      </p>
    </div>
  );
}

/** This month's EMI, or an extra payment, as a spending entry. */
function PayForm({ l, book, today, pay, leftPaise }: { l: RawLoan; book: BookData; today: string; pay?: { month: string; date: string; paise: number }; leftPaise?: number }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(pay ? paiseToRupeeInput(pay.paise) : "");
  const [date, setDate] = useState(pay?.date ?? today);
  const [record, setRecord] = useState(true);
  const wallets = book.wallets.filter((w) => !w.isArchived && !w.goal);
  const [walletId, setWalletId] = useState(l.walletId ?? wallets.find((w) => w.isDefault)?._id ?? wallets.find((w) => w.kind === "bank")?._id ?? wallets[0]?._id ?? "");
  const a = optionalRupees.safeParse(amount);
  const typed = a.success && a.data ? rupeesToPaise(a.data) : 0;
  const saves = !pay && typed > 0 && leftPaise && typed < leftPaise ? whatIf(l, leftPaise, { once: typed }) : null;
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!a.success || !a.data) return setError(t("phOff.msg.vAmount"));
        if (!pay && leftPaise && typed > leftPaise + 100) return setError(t("ploan.vTooMuch", { amount: rs(leftPaise) }));
        start(async () => {
          const res = await localMutate(pay ? { path: `/me/personal/loans/${l._id}/pay`, body: { month: pay.month, amount: a.data, date, walletId } } : { path: `/me/personal/loans/${l._id}/extra`, body: { amount: a.data, date, record, ...(record ? { walletId } : {}) } });
          if (!res.ok) return setError(res.error);
          toast.success(t(pay ? "ploan.noted" : "ploan.extraNoted"));
          close();
        });
      }}
    >
      <FormError message={error} />
      <Field label={t("ph.hh.amountPaid")} htmlFor="ln-amt">
        <Input id="ln-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="10000" />
      </Field>
      {saves && saves.monthsSooner > 0 && (
        <p className="rounded-2xl bg-emerald-500/10 p-3 text-sm font-semibold text-success">
          {t("ploan.sooner", { time: howLong(t, saves.monthsSooner) })} {t("ploan.saves", { amount: rs(saves.savedPaise) })}
        </p>
      )}
      <Field label={t("ph.hh.payDate")} htmlFor="ln-date">
        <Input id="ln-date" type="date" value={date} max={today} min={pay ? undefined : l.asOf} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {!pay && (
        <label className="flex min-h-11 items-center gap-2.5 text-[0.9375rem] font-medium">
          <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="size-5 accent-primary" /> {t("ploan.record")}
        </label>
      )}
      {record && (
        <Field label={t("ph.passbook.wallet")} htmlFor="ln-wallet">
          <NativeSelect id="ln-wallet" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            {wallets.map((w) => (
              <option key={w._id} value={w._id}>
                {walletName(t, w)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}

/* ------------------------------------------------------------------ add / edit */

function LoanDialog({ book, today, item, leftPaise }: { book: BookData; today: string; item?: RawLoan; leftPaise?: number }) {
  const t = useT();
  return (
    <FormDialog trigger={item ? <><Pencil /> {t("ploan.edit")}</> : <><Plus /> {t("ploan.add")}</>} triggerVariant={item ? "ghost" : "default"} title={item ? t("ploan.edit") : t("ploan.add")} description={t("ploan.formDesc")} icon={<Landmark />} tone="indigo" openParam={item ? `edit-${item._id}` : "new"}>
      <LoanForm book={book} today={today} item={item} leftPaise={leftPaise} />
    </FormDialog>
  );
}

function LoanForm({ book, today, item, leftPaise }: { book: BookData; today: string; item?: RawLoan; leftPaise?: number }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const shownLeft = leftPaise !== undefined ? paiseToRupeeInput(Math.round(leftPaise / 100) * 100) : "";
  const [kind, setKind] = useState<LoanKind>(item?.kind ?? "home");
  const [name, setName] = useState(item?.name ?? t("ploan.kinds.home"));
  const [left, setLeft] = useState(shownLeft);
  const [only, setOnly] = useState(item ? item.emiPaise === null : false);
  const [emi, setEmi] = useState(item?.emiPaise ? paiseToRupeeInput(item.emiPaise) : "");
  const [know, setKnow] = useState<"rate" | "emis">("rate");
  const [rate, setRate] = useState(item ? String(item.rate) : "");
  const [emis, setEmis] = useState("");
  const [dueDay, setDueDay] = useState(String(item?.dueDay ?? 5));
  const category = item?.categoryId ?? (book.categories.find((k) => k.key === "loan" && !k.isArchived) ?? book.categories.find((k) => k.kind === "expense" && !k.isArchived))?._id;
  const pick = (k: LoanKind) => {
    setKind(k);
    if (!item) setName(k === "other" ? "" : t(`ploan.kinds.${k}` as Key));
  };
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const l = optionalRupees.safeParse(left);
        const m = optionalRupees.safeParse(emi);
        if (!name.trim()) return setError(t("ph.settings.vName"));
        if (!l.success || !l.data) return setError(t("ploan.vLeft"));
        if (!only && (!m.success || !m.data)) return setError(t("ploan.vEmi"));
        const leftP = rupeesToPaise(l.data);
        const emiP = only ? null : rupeesToPaise(m.data!);
        const byEmis = know === "emis" && !only;
        const r = byEmis ? rateFor(leftP, emiP!, Math.round(Number(emis)) || 0) : /^\d{1,3}(\.\d{1,3})?$/.test(rate.trim()) ? Number(rate) : null;
        if (r === null || r > 100) return setError(t(byEmis ? "ploan.vEmis" : "ploan.vRate"));
        if (!emiCovers(leftP, r, emiP)) return setError(t("phOff.msg.vEmiLow"));
        // the amount left as it was shown: the loan goes on from where it began
        const same = !!item && left === shownLeft;
        const body = { name: name.trim(), kind, rate: r, emi: only ? null : m.data, dueDay: Number(dueDay), categoryId: category, ...(same ? {} : { left: l.data, asOf: today }) };
        start(async () => {
          setError(null);
          const res = await localMutate(item ? { path: `/me/personal/loans/${item._id}`, method: "PATCH", body } : { path: "/me/personal/loans", body });
          if (!res.ok) return setError(res.error);
          toast.success(t("ph.settings.saved"));
          close();
        });
      }}
    >
      <FormError message={error} />
      {!item && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t("ploan.what")}</legend>
          <ChoicePills label={t("ploan.what")} value={kind} onChange={pick} options={LOAN_KINDS.map((k) => ({ value: k, label: t(`ploan.kinds.${k}` as Key) }))} />
        </fieldset>
      )}
      <Field label={t("ph.settings.name")} htmlFor="ln-name">
        <Input id="ln-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t("ploan.leftNow")} htmlFor="ln-left" hint={t("ploan.leftHint")}>
        <Input id="ln-left" inputMode="decimal" value={left} onChange={(e) => setLeft(e.target.value)} placeholder="500000" />
      </Field>
      <label className="flex min-h-11 items-center gap-2.5 text-[0.9375rem] font-medium">
        <input
          type="checkbox"
          checked={only}
          onChange={(e) => {
            setOnly(e.target.checked);
            setKnow("rate");
          }}
          className="size-5 accent-primary"
        />
        {t("ploan.onlyInterest")}
      </label>
      {!only && (
        <Field label={t("ploan.emi")} htmlFor="ln-emi">
          <Input id="ln-emi" inputMode="decimal" value={emi} onChange={(e) => setEmi(e.target.value)} placeholder="12000" />
        </Field>
      )}
      {!only && !item && <ChoicePills label={t("ploan.know")} value={know} onChange={setKnow} options={[{ value: "rate", label: t("ploan.knowRate") }, { value: "emis", label: t("ploan.knowEmis") }]} />}
      {know === "rate" || only ? (
        <Field label={t("ploan.rate")} htmlFor="ln-rate">
          <Input id="ln-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="8.5" />
        </Field>
      ) : (
        <Field label={t("ploan.emisLeft")} htmlFor="ln-emis">
          <Input id="ln-emis" inputMode="numeric" value={emis} onChange={(e) => setEmis(e.target.value)} placeholder="48" />
        </Field>
      )}
      <Field label={t("ploan.day")} htmlFor="ln-day">
        <NativeSelect id="ln-day" value={dueDay} onChange={(e) => setDueDay(e.target.value)}>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {t("safe.dayN", { n: i + 1 })}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}
