"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Building2, ChevronDown, ChevronRight, HandCoins, ImagePlus, Loader2, Lock, LogIn, RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconChip, SectionTitle } from "@/components/app/bits";
import { Field } from "@/components/app/field";
import { AmountInput } from "@/components/app/form-bits";
import { PageHeader } from "@/components/app/page-header";
import { apiRead } from "@/app/actions/api";
import { useLang, useT } from "@/i18n/client";
import { formatDate, formatINR, todayISO } from "@/lib/format";
import { canReceiveShares } from "@/lib/native-plugins";
import { rupees } from "@/lib/schemas";
import { dropSharedImage, getSharedImage, handOverPaid } from "@/lib/shared-image";
import { cn } from "@/lib/utils";
import type { OcrStage } from "./bill-ocr";
import { NewEntryDialog, TYPE_LOOK } from "./entry-dialog";
import { readPayment, walletFor, type PaymentRead } from "./payment-read";
import { isGuest } from "./offline/store";
import { OfflineGate, useLocalBook } from "./offline/personal-offline";

interface MandalOption {
  _id: string;
  name: string;
  status: string;
  linked: boolean;
  payNowPaise?: number;
  /** may record what members pay */
  canCollect?: boolean;
}

/** more Mandals than this wait behind "Other Mandals" */
const FIRST_MANDALS = 2;
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\d]+/gu, " ").trim();
/** The Mandal this payment is most likely for comes first: its name is the payee's, else its due is the amount. */
function likeliest(list: MandalOption[], r: PaymentRead | null, paise: number): MandalOption[] {
  const payee = r?.merchant ? plain(r.merchant) : "";
  const score = (m: MandalOption) => (payee.length > 3 && (plain(m.name).includes(payee) || payee.includes(plain(m.name))) ? 2 : 0) + (paise > 0 && m.payNowPaise === paise ? 1 : 0);
  return [...list].sort((a, b) => score(b) - score(a));
}

function Shared() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const book = useLocalBook();
  const [picture, setPicture] = useState<{ url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<{ s: OcrStage; p: number } | null>(null);
  const [read, setRead] = useState<PaymentRead | null>(null);
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [mandals, setMandals] = useState<MandalOption[] | "failed" | null>(null);
  const [allMandals, setAllMandals] = useState(false);
  /** "A member paid", for an admin of several Mandals: which one */
  const [whichOpen, setWhichOpen] = useState(false);
  const guest = isGuest();
  /** only the picture chosen last fills the page */
  const turn = useRef(0);

  const categories = book.categories;
  const start = useCallback(
    async (file: File) => {
      const mine = ++turn.current;
      setPicture((p) => {
        if (p) URL.revokeObjectURL(p.url);
        return { url: URL.createObjectURL(file) };
      });
      setRead(null);
      setAmount("");
      setAmountError(null);
      setBusy(true);
      setStage(null);
      const r = await readPayment(file, lang, categories, (s, p) => mine === turn.current && setStage({ s, p })).catch(() => null);
      if (mine !== turn.current) return;
      setRead(r);
      setAmount(r?.amount ? r.amount.replace(/\.00$/, "") : "");
      setBusy(false);
    },
    [lang, categories],
  );

  // a picture shared from another app is waiting: read it straight away
  const looked = useRef(false);
  useEffect(() => {
    if (looked.current) return;
    looked.current = true;
    void getSharedImage().then((f) => f && start(f));
  }, [start]);

  const loadMandals = useCallback(() => {
    if (isGuest()) return;
    void apiRead<{ items: MandalOption[] }>("/me/mandals")
      .then((r) => setMandals(r.ok ? r.data.items.filter((m) => m.status === "active" && (m.linked || m.canCollect)) : "failed"))
      .catch(() => setMandals("failed"));
  }, []);
  useEffect(loadMandals, [loadMandals]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return void toast.warning(t("shot.picturesOnly"));
    void start(f);
  };
  const picker = (primary: boolean) => (
    <label className={cn("relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50", primary ? "h-13 w-full bg-primary px-5 text-primary-foreground" : "-ml-2 min-h-11 px-2 text-sm text-primary hover:bg-primary/10")}>
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          pick(f);
        }}
      />
      <ImagePlus className="size-5" /> {t(primary ? "shot.pick" : "shot.another")}
    </label>
  );

  if (!picture)
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-3xl bg-card p-6 text-center shadow-card ring-1 ring-foreground/[0.06]">
        <IconChip tone="sky">
          <ImagePlus />
        </IconChip>
        <p>{t("shot.desc")}</p>
        {picker(true)}
        {canReceiveShares() && <p className="text-sm text-muted-foreground">{t("shot.how")}</p>}
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" /> {t("shot.private")}
        </p>
      </div>
    );

  const income = read?.type === "income";
  const parsed = rupees.safeParse(amount);
  const paise = parsed.success ? Math.round(Number(parsed.data) * 100) : 0;
  /** the amount is needed before going on */
  const ready = () => {
    setAmountError(parsed.success ? null : parsed.error.issues[0].message);
    return parsed.success;
  };
  const toPersonal = () => {
    if (!ready()) return;
    void dropSharedImage();
    setEntryOpen(true);
  };
  const toMandal = (m: MandalOption) => {
    if (!ready()) return;
    void dropSharedImage();
    handOverPaid(m._id, { amount, date: read?.date ?? null, reference: read?.reference ?? null });
    router.push(`/org/${m._id}/my?pay=1`);
  };
  /** an admin: a member paid, and sent this screenshot */
  const fromMember = (m: MandalOption) => {
    if (!ready()) return;
    void dropSharedImage();
    handOverPaid(m._id, { amount, date: read?.date ?? null, reference: read?.reference ?? null, payer: read?.payer ?? null });
    router.push(`/org/${m._id}/collect/screenshot`);
  };
  const list = Array.isArray(mandals) ? likeliest(mandals, read, paise) : [];
  const mine = income ? [] : list.filter((m) => m.linked);
  const run = list.filter((m) => m.canCollect);
  const mineShown = allMandals || mine.length <= FIRST_MANDALS + 1 ? mine : mine.slice(0, FIRST_MANDALS);
  const choice = "flex min-h-16 w-full items-center gap-3 rounded-2xl bg-card p-3 text-left shadow-card ring-1 ring-foreground/[0.06] transition-colors hover:bg-muted/60 active:bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
  const facts = [read?.merchant && [t(income ? "shot.gotFrom" : "shot.paidTo"), read.merchant], read?.date && [t("shot.date"), formatDate(read.date)], read?.reference && [t("shot.ref"), read.reference]].filter((x): x is string[] => !!x);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      {/* the picture beside the amount read from it, so the two are easy to compare */}
      <div className="grid grid-cols-[6.5rem_1fr] items-center gap-3 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06] sm:grid-cols-[10rem_1fr] sm:gap-5 sm:p-4">
        <a href={picture.url} target="_blank" rel="noopener" className="overflow-hidden rounded-xl ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {/* the person's own picture, from this phone: nothing for next/image to optimise */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture.url} alt={t("shot.title")} className="max-h-56 w-full object-contain sm:max-h-80" />
        </a>
        {busy ? (
          <p role="status" className="flex items-center gap-2 font-semibold">
            <Loader2 className="size-5 shrink-0 animate-spin text-primary" /> {stage?.s === "reading" ? t("shot.reading", { pct: Math.round(stage.p * 100) }) : t("shot.preparing")}
          </p>
        ) : (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <Field className="w-full" label={t("shot.amount")} htmlFor="shot-amount" error={amountError ?? undefined} hint={t(!read ? "shot.notRead" : read.amount ? "shot.check" : "shot.typeIt")}>
              <AmountInput id="shot-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            {picker(false)}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {!busy && (
          <>
            {read?.problem && (
              <p role="alert" className="flex items-start gap-2 rounded-2xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-500/25 dark:text-rose-200">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {t(read.problem === "failed" ? "shot.failed" : "shot.pending")}
              </p>
            )}
            {facts.length > 0 && (
              <dl className="flex flex-col gap-1.5 px-1 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">{k}</dt>
                    <dd className="min-w-0 text-right font-semibold break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <section>
              <SectionTitle>{t("shot.where")}</SectionTitle>
              <div className="flex flex-col gap-2">
                <button type="button" onClick={toPersonal} className={choice}>
                  <IconChip tone={TYPE_LOOK[income ? "income" : "expense"].tone}>{TYPE_LOOK[income ? "income" : "expense"].icon}</IconChip>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{t(income ? "shot.got" : "shot.spent")}</span>
                    <span className="block text-sm text-muted-foreground">{t("shot.mine")}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
                {!income && guest && (
                  <Link href="/login?next=/personal/shared" className={choice}>
                    <IconChip tone="violet">
                      <LogIn />
                    </IconChip>
                    <span className="min-w-0 flex-1 font-bold">{t("shot.signIn")}</span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </Link>
                )}
                {mandals === "failed" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 p-3 text-sm">
                    <span>{t("shot.mandalsFailed")}</span>
                    <Button type="button" variant="outline" size="sm" onClick={loadMandals}>
                      <RefreshCw /> {t("shot.retry")}
                    </Button>
                  </div>
                )}
                {mineShown.map((m) => (
                  <button key={m._id} type="button" onClick={() => toMandal(m)} className={choice}>
                    <IconChip tone="violet">
                      <Building2 />
                    </IconChip>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold break-words">{t("shot.toMandal", { name: m.name })}</span>
                      <span className="block text-sm text-muted-foreground">{m.payNowPaise ? t("shot.dueNow", { amount: formatINR(m.payNowPaise) }) : t("shot.nothingDue")}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
                {mineShown.length < mine.length && (
                  <Button type="button" variant="ghost" className="self-start text-primary" onClick={() => setAllMandals(true)}>
                    <ChevronDown /> {t("byshot.others", { n: mine.length - mineShown.length })}
                  </Button>
                )}
                {run.length > 0 && (
                  <button type="button" onClick={() => (run.length === 1 ? fromMember(run[0]) : setWhichOpen(!whichOpen))} aria-expanded={run.length > 1 ? whichOpen : undefined} className={choice}>
                    <IconChip tone="emerald">
                      <HandCoins />
                    </IconChip>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{t("byshot.aMember")}</span>
                      <span className="block text-sm break-words text-muted-foreground">{run.length === 1 ? t("byshot.recordIn", { name: run[0].name }) : t("byshot.which")}</span>
                    </span>
                    {run.length === 1 ? <ChevronRight className="size-5 shrink-0 text-muted-foreground" /> : <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", whichOpen && "rotate-180")} />}
                  </button>
                )}
                {whichOpen && run.length > 1 && (
                  <ul className="ml-5 flex flex-col divide-y divide-border rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
                    {run.map((m) => (
                      <li key={m._id}>
                        <button type="button" onClick={() => fromMember(m)} className="flex min-h-12 w-full items-center gap-3 px-3.5 text-left font-semibold active:bg-muted">
                          <span className="min-w-0 flex-1 break-words">{m.name}</span>
                          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {mine.length > 0 && <p className="mt-2 text-sm text-muted-foreground">{t("shot.mandalNote")}</p>}
            </section>
          </>
        )}
      </div>
      <NewEntryDialog
        book={book}
        type={entryOpen ? (income ? "income" : "expense") : null}
        onClose={() => setEntryOpen(false)}
        defaults={{ amount, date: read?.date ?? todayISO(), note: read?.merchant ?? undefined, categoryId: read?.categoryId ?? undefined, walletId: read ? walletFor(read, book.wallets)?._id : undefined }}
      />
    </div>
  );
}

export function SharedPage() {
  const t = useT();
  return (
    <>
      <PageHeader title={t("shot.title")} description={t("shot.desc")} />
      <OfflineGate>
        <Shared />
      </OfflineGate>
    </>
  );
}
