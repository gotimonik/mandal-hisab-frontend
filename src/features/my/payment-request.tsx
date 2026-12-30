"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Check, HandCoins, Heart, ImagePlus, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DuplicateNotice, isRepeat } from "@/components/app/duplicate-notice";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { apiRead } from "@/app/actions/api";
import { apiMutate } from "@/lib/api-client";
import { METHOD_LABEL, formatDate, label, newIdempotencyKey, paiseToRupeeInput, todayISO } from "@/lib/format";
import { rupees, rupeesOrZero } from "@/lib/schemas";
import { takePaid, type PaidDetails } from "@/lib/shared-image";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/i18n/client";
import { intlLocale, type Key, type Lang } from "@/i18n/core";
import { useMoney } from "@/components/app/currency";
import { IconChip } from "@/components/app/bits";
import { AmountInput, ChoicePills, FormNote, MethodField, SubmitButton } from "@/components/app/form-bits";
import { UpiPayPanel, type UpiPayee } from "./upi-pay";
import type { Tone } from "@/lib/tones";

type Purpose = "hapta" | "upad" | "other";

type LastPaid = { amountPaise: number; date: string };
type SchemeOpt = { _id: string; name: string; frequency: string; duePaise: number; months: number; remainingPaise: number; nextPaise: number; nextLabel: string | null; lastPaid?: LastPaid | null };

interface Options {
  schemes: SchemeOpt[];
  hapta: { duePaise: number; months: number; pendingPaise: number; lastPaid?: LastPaid | null };
  upads: { _id: string; number: string; interestDuePaise: number; outstandingPaise: number; monthlyRate: string; unpaidMonths: string[] }[];
  /** interest paid ahead; used first for the next interest */
  upadAdvancePaise?: number;
  methods: string[];
  /** the Mandal's UPI ID when it takes UPI (null: cash only) */
  upi?: UpiPayee | null;
}

/** UPI transaction id (UTR): 12 digits; spaces / dashes people copy along are dropped. */
const cleanUtr = (v: string) => v.replace(/[\s-]/g, "");

const monthName = (lang: Lang, m: string) => new Intl.DateTimeFormat(intlLocale(lang), { month: "short", year: "numeric", timeZone: "UTC", numberingSystem: "latn" }).format(new Date(`${m}-01T00:00:00Z`));

function Form({ first }: { methods: string[]; first?: Purpose }) {
  const money = useMoney();
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const t = useT();
  const lang = useLang();
  const methodLabel = (m: string) => (m in METHOD_LABEL ? t(`pay.method.${m}` as Key) : label(METHOD_LABEL, m));
  const [opts, setOpts] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<Purpose>(first ?? "hapta");
  const [amount, setAmount] = useState("");
  const [loanId, setLoanId] = useState("");
  const [schemeId, setSchemeId] = useState("");
  const [interest, setInterest] = useState("");
  const [principal, setPrincipal] = useState("");
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** nothing is due for this scheme, and the member said they paid ahead (its id, "" without schemes) */
  const [aheadFor, setAheadFor] = useState<string | null>(null);
  /** already reported / recorded: the server's question */
  const [dup, setDup] = useState<string | null>(null);
  const [key] = useState(() => newIdempotencyKey("req"));
  const [pending, start] = useTransition();
  /** filled in from a payment screenshot: what to say about it (and no "pay by UPI" panel: it's paid) */
  const [shot, setShot] = useState<{ text: string; warn: boolean } | null>(null);
  /** a screenshot is being read, in % */
  const [reading, setReading] = useState<number | null>(null);
  // handed over by the "Payment screenshot" page (features/personal/shared)
  const handed = useRef<PaidDetails | null>(null);

  /** Put what a payment screenshot says into the form, for this Mandal's dues. */
  const fillPaid = (p: PaidDetails, o: Options, now: Purpose, warning?: string) => {
    const paid = p.amount ? Math.round(Number(p.amount) * 100) : 0;
    const upadDue = Math.max(0, o.upads.reduce((s, u) => s + u.interestDuePaise, 0) - (o.upadAdvancePaise ?? 0));
    const s0 = o.schemes?.find((x) => x.duePaise === paid) ?? o.schemes?.find((x) => x.nextPaise === paid);
    // exactly the upad interest, and not a hapta: it's for the upad
    const forUpad = o.upads.length > 0 && (now === "upad" || (now === "hapta" && paid > 0 && paid === upadDue && paid !== o.hapta.duePaise && !s0));
    if (paid) {
      if (forUpad) {
        setPurpose("upad");
        // one upad: its interest first, the rest is upad returned
        const due = o.upads[0].interestDuePaise;
        const one = o.upads.length === 1 && paid > due;
        setInterest(one ? (due ? paiseToRupeeInput(due) : "") : paiseToRupeeInput(paid));
        setPrincipal(one ? paiseToRupeeInput(paid - due) : "");
      }
      if (s0) setSchemeId(s0._id);
      setAmount(paiseToRupeeInput(paid));
    }
    if (p.date && p.date <= todayISO()) setDate(p.date);
    const cashOnly = !o.upi;
    if (!cashOnly) setMethod("upi");
    if (p.reference) {
      if (cashOnly) setNotes(`UPI ${p.reference}`);
      else setReference(p.reference);
    }
    setError(null);
    setDup(null);
    const words = [warning, !paid && t("shot.typeIt"), cashOnly && p.reference ? t("shot.cashOnly") : t("shot.filled")].filter(Boolean).join(" ");
    setShot({ text: words, warn: !!warning || !paid });
  };

  const readShot = async (file: File) => {
    if (!opts) return;
    if (!file.type.startsWith("image/")) return setError(t("shot.picturesOnly"));
    setError(null);
    setShot(null);
    setReading(0);
    const { readPayment } = await import("@/features/personal/payment-read");
    const r = await readPayment(file, lang, [], (s, p) => s === "reading" && setReading(Math.round(p * 100))).catch(() => null);
    setReading(null);
    if (!r || (!r.amount && !r.reference && !r.date)) return setShot({ text: t("shot.notRead"), warn: true });
    fillPaid(r, opts, purpose, r.problem ? t(r.problem === "failed" ? "shot.failed" : "shot.pending") : undefined);
  };

  useEffect(() => {
    handed.current ??= takePaid(orgId);
    apiRead<Options>(`/orgs/${orgId}/me/payment-options`).then((r) => {
      if (!r.ok) return setLoadError(r.error);
      setOpts(r.data);
      if (r.data.upads.length === 0) setPurpose((p) => (p === "upad" ? "hapta" : p));
      const s0 = r.data.schemes?.[0];
      if (s0) {
        setSchemeId(s0._id);
        setAmount(paiseToRupeeInput(s0.duePaise || s0.nextPaise));
      } else setAmount(r.data.hapta.duePaise ? paiseToRupeeInput(r.data.hapta.duePaise) : "");
      const first = r.data.upads[0];
      if (r.data.upads.length > 1) {
        // several upads: start with "interest on all of them" — one payment, one receipt
        const due = Math.max(0, r.data.upads.reduce((t, u) => t + u.interestDuePaise, 0) - (r.data.upadAdvancePaise ?? 0));
        setLoanId("all");
        setInterest(due ? paiseToRupeeInput(due) : "");
      } else if (first) {
        setLoanId(first._id);
        setInterest(first.interestDuePaise ? paiseToRupeeInput(first.interestDuePaise) : "");
      }
      if (handed.current) fillPaid(handed.current, r.data, "hapta");
    });
    // once per Mandal: filling in again would undo what was typed since
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const upad = opts?.upads.find((u) => u._id === loanId);
  const scheme = opts?.schemes?.find((x) => x._id === schemeId);
  const pickScheme = (x: SchemeOpt) => {
    setSchemeId(x._id);
    setAmount(paiseToRupeeInput(x.duePaise || x.nextPaise));
    setError(null);
    setDup(null);
  };
  // this month's hapta is already paid (often entered by the admin): say so instead of offering next month's
  const lastPaid = scheme ? scheme.lastPaid : opts?.hapta.lastPaid;
  const settled = purpose === "hapta" && !!opts && !!lastPaid && (scheme ? scheme.duePaise : opts.hapta.duePaise) === 0;
  const advance = settled && aheadFor === schemeId;
  const alreadyPaid = settled && !advance;
  const allDuePaise = Math.max(0, (opts?.upads ?? []).reduce((t, u) => t + u.interestDuePaise, 0) - (opts?.upadAdvancePaise ?? 0));
  const pickUpad = (id: string) => {
    setLoanId(id);
    const u = opts?.upads.find((x) => x._id === id);
    const due = id === "all" ? allDuePaise : (u?.interestDuePaise ?? 0);
    setInterest(due ? paiseToRupeeInput(due) : "");
    setPrincipal("");
  };

  const save = (confirmDuplicate = false) => {
    setError(null);
    if (method === "upi" && !/^\d{12}$/.test(cleanUtr(reference))) return setError(t("pay.vUtr"));
    const ref = method === "upi" ? cleanUtr(reference) : reference.trim();
    let req: { path: string; body: Record<string, unknown> };
    if (purpose === "upad") {
      const i = rupeesOrZero.safeParse(interest);
      const p = rupeesOrZero.safeParse(principal);
      if (!loanId) return setError(t("pay.vUpad"));
      if (!i.success) return setError(t("pay.vInterest", { msg: i.error.issues[0].message }));
      if (!p.success) return setError(t("pay.vReturned", { msg: p.error.issues[0].message }));
      if (Number(i.data) <= 0 && Number(p.data) <= 0) return setError(t("pay.vEnter"));
      req = { path: `/orgs/${orgId}/me/upad-payments`, body: { loanId, interestAmount: i.data, principalAmount: p.data, date, method, reference: ref || undefined, notes: notes || undefined, idempotencyKey: key } };
    } else {
      const a = rupees.safeParse(amount);
      if (!a.success) return setError(a.error.issues[0].message);
      if (purpose === "other" && notes.trim().length < 2) return setError(t("pay.vOther"));
      if (purpose === "hapta" && scheme && Math.round(Number(a.data) * 100) > scheme.remainingPaise) return setError(t("pay.vTooMuch", { amount: money.fmt(scheme.remainingPaise), name: scheme.name }));
      req = { path: `/orgs/${orgId}/me/payment-requests`, body: { purpose, amount: a.data, schemeId: purpose === "hapta" && scheme ? scheme._id : undefined, date, method, reference: ref || undefined, notes: notes || undefined, idempotencyKey: key, advance: advance || undefined, confirmDuplicate: confirmDuplicate || undefined } };
    }
    start(async () => {
      const res = await apiMutate(req);
      if (!res.ok && isRepeat(res)) return setDup(res.error);
      setDup(null);
      if (!res.ok) return setError(res.fieldErrors?.interestAmount ?? res.fieldErrors?.amount ?? res.error);
      toast.success(t("pay.sent"));
      close();
      router.refresh();
    });
  };

  if (loadError) return <FormError message={loadError} />;
  if (!opts) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {t("pay.loadingOwe")}
      </div>
    );
  }

  // UPI only when the Mandal has it on and its UPI ID is set
  const methods = opts.upi ? opts.methods : opts.methods.filter((m) => m !== "upi");
  const paise = (v: string) => {
    const r = rupeesOrZero.safeParse(v);
    return r.success ? Math.round(Number(r.data) * 100) : 0;
  };
  const payPaise = purpose === "upad" ? paise(interest) + paise(principal) : paise(amount);
  const payNote = purpose === "upad" ? t("pay.upad") : purpose === "other" ? notes : scheme ? scheme.name : t("pay.monthly");

  const choices: { key: Purpose; title: string; hint: React.ReactNode; icon: React.ReactNode; tone: Tone; show: boolean }[] = [
    { key: "hapta", title: opts.schemes?.length ? t("pay.hapta") : t("pay.monthly"), icon: <CalendarDays />, tone: "indigo", show: true, hint: opts.hapta.duePaise ? t("pay.dueNow", { amount: money.fmt(opts.hapta.duePaise) }) : t("pay.nothingNow") },
    { key: "upad", title: t("pay.upad"), icon: <HandCoins />, tone: "orange", show: opts.upads.length > 0, hint: t("pay.upadInterestDue", { amount: money.fmt(opts.upads.reduce((s, u) => s + u.interestDuePaise, 0)) }) },
    { key: "other", title: t("pay.other"), icon: <Heart />, tone: "pink", show: true, hint: t("pay.otherHint") },
  ];

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <FormError message={error} />
      <label className={cn("flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl border border-dashed border-foreground/20 px-2.5 py-1.5 hover:bg-muted/50 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40", reading !== null && "pointer-events-none opacity-70")}>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={reading !== null}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void readShot(f);
          }}
        />
        <IconChip tone="sky" size="sm">
          {reading !== null ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        </IconChip>
        <span className="text-sm font-semibold">{reading === null ? t("shot.fill") : reading ? t("shot.reading", { pct: reading }) : t("shot.preparing")}</span>
      </label>
      {shot && <FormNote tone={shot.warn ? "warn" : "good"}>{shot.text}</FormNote>}
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t("pay.whatFor")}</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {choices
            .filter((c) => c.show)
            .map((c) => (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={purpose === c.key}
                onClick={() => {
                  setPurpose(c.key);
                  setError(null);
                  setDup(null);
                }}
                className={cn(
                  "relative flex flex-col items-start gap-1.5 rounded-2xl p-2.5 text-left text-sm ring-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                  purpose === c.key ? "bg-primary/10 ring-2 ring-primary" : "bg-card ring-foreground/10 hover:bg-muted",
                )}
              >
                {purpose === c.key && <Check className="absolute top-2 right-2 size-3.5 text-primary" aria-hidden />}
                <IconChip tone={c.tone} size="sm">
                  {c.icon}
                </IconChip>
                <span className="font-semibold leading-tight">{c.title}</span>
                <span className="text-xs leading-snug text-muted-foreground">{c.hint}</span>
              </button>
            ))}
        </div>
      </fieldset>

      {purpose === "hapta" && opts.schemes?.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t("pay.whichScheme")}</legend>
          <div className="flex flex-col gap-1.5" role="radiogroup">
            {opts.schemes.map((x) => {
              const on = x._id === schemeId;
              return (
                <button
                  key={x._id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickScheme(x)}
                  className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ring-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40", on ? "bg-primary/10 ring-2 ring-primary" : "bg-card ring-foreground/10 hover:bg-muted")}
                >
                  <span className={cn("grid size-4 shrink-0 place-items-center rounded-full ring-2", on ? "ring-primary" : "ring-foreground/25")} aria-hidden>
                    {on && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{x.name}</span>
                    <span className="block text-xs text-muted-foreground">{t("pay.schemeLeft", { amount: money.fmt(x.remainingPaise) })}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    {x.duePaise > 0 ? (
                      <span className="font-semibold text-rose-700 dark:text-rose-300">{t("pay.dueNow", { amount: money.fmt(x.duePaise) })}</span>
                    ) : (
                      <span className="text-muted-foreground">{t("pay.schemeNext", { label: x.nextLabel ?? "", amount: money.fmt(x.nextPaise) })}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      {alreadyPaid && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl bg-emerald-500/10 p-4 text-sm ring-1 ring-emerald-500/25">
          <p className="flex items-center gap-2 text-base font-bold text-emerald-800 dark:text-emerald-200">
            <Check className="size-5 shrink-0" /> {t("pay.paidTitle")}
          </p>
          <p>{t("pay.paidOn", { amount: money.fmt(lastPaid!.amountPaise), date: formatDate(lastPaid!.date) })}</p>
          <p className="text-muted-foreground">{scheme?.nextLabel ? t("pay.paidAdvance", { label: scheme.nextLabel }) : t("pay.paidAdvanceNoLabel")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={close}>
              {t("pay.paidClose")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setAheadFor(schemeId)}>
              {t("pay.paidSend")}
            </Button>
          </div>
        </div>
      )}
      {advance && scheme?.nextLabel && <FormNote>{t("pay.advanceNote", { label: scheme.nextLabel })}</FormNote>}
      {purpose === "hapta" && !alreadyPaid && (
        <Field
          label={t("pay.amountPaid")}
          htmlFor="pr-amount"
          hint={scheme ? t("pay.goesTo", { name: scheme.name }) : opts.hapta.months > 1 ? t("pay.oldestFirst", { n: opts.hapta.months }) : opts.hapta.months === 1 ? t("pay.oneMonthDue") : t("pay.nextHapta")}
        >
          <AmountInput id="pr-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      )}
      {purpose === "hapta" && scheme && !alreadyPaid && (
        <ChoicePills
          label={t("pay.amountPaid")}
          value={amount}
          onChange={setAmount}
          options={[
            ...(scheme.duePaise > 0 ? [{ value: paiseToRupeeInput(scheme.duePaise), label: t("pay.dueNow", { amount: money.fmt(scheme.duePaise) }) }] : [{ value: paiseToRupeeInput(scheme.nextPaise), label: t("pay.oneMonth", { amount: money.fmt(scheme.nextPaise) }) }]),
            ...(scheme.remainingPaise > (scheme.duePaise || scheme.nextPaise) ? [{ value: paiseToRupeeInput(scheme.remainingPaise), label: t("pay.allLeft", { amount: money.fmt(scheme.remainingPaise) }) }] : []),
          ]}
        />
      )}
      {purpose === "hapta" && !scheme && opts.hapta.duePaise > 0 && (
        <ChoicePills label={t("pay.amountPaid")} value={amount} onChange={setAmount} options={[{ value: paiseToRupeeInput(opts.hapta.duePaise), label: t("pay.dueNow", { amount: money.fmt(opts.hapta.duePaise) }) }]} />
      )}
      {purpose === "hapta" && opts.hapta.pendingPaise > 0 && (
        <FormNote tone="warn">{t("pay.waiting", { amount: money.fmt(opts.hapta.pendingPaise) })}</FormNote>
      )}

      {purpose === "upad" && (
        <>
          {opts.upads.length > 1 && (
            <Field label={t("pay.whichUpad")} htmlFor="pr-upad">
              <NativeSelect id="pr-upad" value={loanId} onChange={(e) => pickUpad(e.target.value)}>
                <option value="all">{t("pay.allUpads")}</option>
                {opts.upads.map((u) => (
                  <option key={u._id} value={u._id}>
                    {t("pay.optOutstanding", { number: u.number, amount: money.fmt(u.outstandingPaise) })}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          {upad && (
            <FormNote>
              {t("pay.outstandingAt", { number: upad.number, amount: money.fmt(upad.outstandingPaise), rate: upad.monthlyRate, due: money.fmt(upad.interestDuePaise) })}
              {upad.unpaidMonths.length > 0 && <> ({upad.unpaidMonths.map((m) => monthName(lang, m)).join(", ")})</>}
            </FormNote>
          )}
          {loanId === "all" && <FormNote>{t("pay.allUpadsDue", { due: money.fmt(allDuePaise) })}</FormNote>}
          {(opts.upadAdvancePaise ?? 0) > 0 && <FormNote tone="good">{t("pay.advanceYou", { amount: money.fmt(opts.upadAdvancePaise!) })}</FormNote>}
          <div className={cn("grid gap-3", loanId === "all" ? "grid-cols-1" : "grid-cols-2")}>
            <Field label={t("pay.interestPaid")} htmlFor="pr-int">
              <AmountInput id="pr-int" placeholder="0" className="text-xl md:text-lg" value={interest} onChange={(e) => setInterest(e.target.value)} />
            </Field>
            {loanId !== "all" && (
              <Field label={t("pay.upadReturned")} htmlFor="pr-princ" hint={t("common.optional")}>
                <AmountInput id="pr-princ" placeholder="0" className="text-xl md:text-lg" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
              </Field>
            )}
          </div>
          {(() => {
            const v = rupeesOrZero.safeParse(interest);
            const paid = v.success ? Math.round(Number(v.data) * 100) : 0;
            const due = loanId === "all" ? allDuePaise : (upad?.interestDuePaise ?? 0);
            return paid > due ? <FormNote tone="good">{t("upad.keptAsAdvance", { amount: money.fmt(paid - due) })}</FormNote> : null;
          })()}
        </>
      )}

      {purpose === "other" && (
        <>
          <Field label={t("pay.amountPaid")} htmlFor="pr-amount-o">
            <AmountInput id="pr-amount-o" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label={t("pay.whatIsIt")} htmlFor="pr-what">
            <Input id="pr-what" maxLength={300} placeholder={t("pay.whatPh")} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </>
      )}

      {!alreadyPaid && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("pay.datePaid")} htmlFor="pr-date">
              <Input id="pr-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <MethodField
              methods={methods}
              value={method}
              onChange={(m) => {
                setMethod(m);
                setError(null);
              }}
              label={t("pay.paidBy")}
              cashLabel={methodLabel("cash")}
              upiLabel={methodLabel("upi")}
            />
          </div>
          {method === "upi" && opts.upi && (
            <>
              {!shot && <UpiPayPanel upi={opts.upi} amountPaise={payPaise} note={payNote} />}
              <Field label={t("pay.utr")} htmlFor="pr-ref" hint={t("pay.utrHint")}>
                <Input id="pr-ref" inputMode="numeric" autoComplete="off" maxLength={20} placeholder="412345678901" value={reference} onChange={(e) => setReference(e.target.value)} />
              </Field>
            </>
          )}
          {purpose !== "other" && (
            <Field label={t("pay.note")} htmlFor="pr-notes">
              <Input id="pr-notes" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          )}
          {dup ? (
            <DuplicateNotice message={dup} pending={pending} onBack={() => setDup(null)} onConfirm={() => save(true)} />
          ) : (
            <SubmitButton pending={pending} icon={<Send />}>
              {advance ? t("pay.sendAdvance") : t("pay.submit")}
            </SubmitButton>
          )}
        </>
      )}
    </form>
  );
}

/** `purpose`: what is picked when it opens (hapta by default); `label`: the button's words when "I have paid" isn't clear enough. */
export function PaymentRequestDialog({ methods, defaultOpen, triggerClassName, purpose, label: text }: { methods: string[]; defaultOpen?: boolean; triggerClassName?: string; purpose?: Purpose; label?: string }) {
  const t = useT();
  return (
    <FormDialog
      defaultOpen={defaultOpen}
      openParam="pay"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <Send /> {text ?? t("pay.iHavePaid")}
        </>
      }
      title={t("pay.title")}
      description={t("pay.desc")}
      icon={<Send />}
      tone="emerald"
    >
      <Form methods={methods} first={purpose} />
    </FormDialog>
  );
}
