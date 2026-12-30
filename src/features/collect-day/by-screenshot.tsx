"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ChevronRight, ImagePlus, Loader2, Lock, Search, SkipForward, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IconChip, MemberAvatar, SectionTitle } from "@/components/app/bits";
import { Field } from "@/components/app/field";
import { AmountInput } from "@/components/app/form-bits";
import { useMoney } from "@/components/app/currency";
import { CollectDuesDialog } from "@/features/members/collect-dues-dialog";
import type { PaymentRead } from "@/features/personal/payment-read";
import { useLang, useT } from "@/i18n/client";
import { formatDate } from "@/lib/format";
import { rupees } from "@/lib/schemas";
import { takePaid } from "@/lib/shared-image";
import { cn } from "@/lib/utils";
import { likelyMember, rememberPayer, rememberedMember } from "./payer";

export interface ShotRow {
  memberId: string;
  name: string;
  membershipNumber: string;
  totalPaise: number;
}

type Read = Pick<PaymentRead, "date" | "reference" | "payer" | "problem">;

/**
 * Payment screenshots from members, one after another: read on the phone, the member found by the
 * name on it (or picked), then the usual "Collect" form opens filled in.
 */
export function ByScreenshot({ orgId, rows }: { orgId: string; rows: ShotRow[] }) {
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  /** the pictures picked, and which one is shown */
  const [files, setFiles] = useState<File[]>([]);
  const [at, setAt] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [read, setRead] = useState<Read | null>(null);
  /** something to record: a picture read (even if badly), or details handed over */
  const [ready, setReady] = useState(false);
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [member, setMember] = useState<ShotRow | null>(null);
  const [done, setDone] = useState(0);
  const turn = useRef(0);

  const clear = () => {
    setRead(null);
    setReady(false);
    setAmount("");
    setAmountError(null);
    setQ("");
    setMember(null);
  };

  const show = async (list: File[], index: number) => {
    const mine = ++turn.current;
    clear();
    setFiles(list);
    setAt(index);
    const file = list[index];
    setUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return file ? URL.createObjectURL(file) : null;
    });
    if (!file) return setProgress(null);
    setProgress(0);
    const { readPayment } = await import("@/features/personal/payment-read");
    const r = await readPayment(file, lang, [], (s, p) => mine === turn.current && s === "reading" && setProgress(Math.round(p * 100))).catch(() => null);
    if (mine !== turn.current) return;
    setProgress(null);
    setRead(r);
    setAmount(r?.amount ? r.amount.replace(/\.00$/, "") : "");
    setReady(true);
  };

  // already read on the "Payment screenshot" page (features/personal/shared)
  // (each time this page comes into view: Next.js keeps a page left behind, and shows it again as it was)
  useEffect(() => {
    const p = takePaid(orgId);
    if (!p) return;
    turn.current++;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- from sessionStorage, once
    clear();
    setFiles([]);
    setAt(0);
    setUrl(null);
    setProgress(null);
    setRead({ date: p.date, reference: p.reference, payer: p.payer ?? null, problem: null });
    setAmount(p.amount ?? "");
    setReady(true);
  }, [orgId]);

  const parsed = rupees.safeParse(amount);
  const paise = parsed.success ? Math.round(Number(parsed.data) * 100) : 0;
  const likely = useMemo(() => (ready ? likelyMember(rows, read?.payer ?? null, paise, rememberedMember(orgId, read?.payer ?? null)) : null), [ready, rows, read, paise, orgId]);
  const words = q.trim().toLowerCase();
  // nobody searched for: who owes exactly this comes first
  const shown = words ? rows.filter((r) => r.name.toLowerCase().includes(words) || r.membershipNumber.toLowerCase().includes(words)) : [...rows].sort((a, b) => Number(b.totalPaise === paise) - Number(a.totalPaise === paise));

  const pick = (r: ShotRow) => {
    setAmountError(parsed.success ? null : parsed.error.issues[0].message);
    if (parsed.success) setMember(r);
  };
  const next = () => {
    if (at + 1 < files.length) void show(files, at + 1);
    else void show([], 0);
  };

  const picker = (
    <label className={cn("relative flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50", ready || progress !== null ? "-ml-2 min-h-11 px-2 text-sm text-primary hover:bg-primary/10" : "h-13 w-full bg-primary px-5 text-primary-foreground")}>
      <input
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          const list = [...(e.target.files ?? [])].filter((f) => f.type.startsWith("image/"));
          const none = !list.length && !!e.target.files?.length;
          e.target.value = "";
          if (none) return void toast.warning(t("shot.picturesOnly"));
          if (list.length) void show(list, 0);
        }}
      />
      <ImagePlus className="size-5" /> {t(ready || progress !== null ? "shot.another" : "byshot.pick")}
    </label>
  );

  const row = (r: ShotRow, strong = false) => (
    <button key={r.memberId} type="button" onClick={() => pick(r)} className={cn("flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card p-2.5 text-left shadow-card transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted", strong ? "ring-2 ring-emerald-500/50" : "ring-1 ring-foreground/[0.06]")}>
      <MemberAvatar name={r.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{r.name}</span>
        <span className="block text-sm text-muted-foreground">{r.totalPaise ? t("byshot.owes", { amount: money.short(r.totalPaise) }) : t("byshot.owesNothing")}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );

  if (!ready && progress === null)
    return (
      <div className="flex flex-col gap-3">
        {done > 0 && (
          <p role="status" className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-3 font-semibold text-emerald-800 ring-1 ring-emerald-500/25 dark:text-emerald-200">
            <CheckCircle2 className="size-5 shrink-0" /> {done === 1 ? t("byshot.done1") : t("byshot.doneN", { n: done })}
          </p>
        )}
        <div className="flex flex-col items-center gap-4 rounded-3xl bg-card p-6 text-center shadow-card ring-1 ring-foreground/[0.06]">
          <IconChip tone="emerald">
            <ImagePlus />
          </IconChip>
          <p>{t("byshot.intro")}</p>
          {picker}
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" /> {t("shot.private")}
          </p>
        </div>
      </div>
    );

  const facts = [read?.payer && [t("byshot.from"), read.payer], read?.date && [t("shot.date"), formatDate(read.date)], read?.reference && [t("shot.ref"), read.reference]].filter((x): x is string[] => !!x);
  return (
    <div className="flex flex-col gap-4">
      {files.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">{t("byshot.nOf", { n: at + 1, of: files.length })}</p>
          <Button type="button" variant="ghost" size="sm" onClick={next}>
            <SkipForward /> {t("byshot.skip")}
          </Button>
        </div>
      )}
      <div className={cn("grid items-center gap-3 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06]", url && "grid-cols-[6.5rem_1fr] sm:grid-cols-[10rem_1fr] sm:gap-5")}>
        {url && (
          <a href={url} target="_blank" rel="noopener" className="overflow-hidden rounded-xl ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            {/* a picture on this phone: nothing for next/image to optimise */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={t("shot.title")} className="max-h-56 w-full object-contain sm:max-h-80" />
          </a>
        )}
        {progress !== null ? (
          <p role="status" className="flex items-center gap-2 font-semibold">
            <Loader2 className="size-5 shrink-0 animate-spin text-primary" /> {progress ? t("shot.reading", { pct: progress }) : t("shot.preparing")}
          </p>
        ) : (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <Field className="w-full" label={t("shot.amount")} htmlFor="by-amount" error={amountError ?? undefined} hint={url ? t(!read ? "shot.notRead" : amount ? "shot.check" : "shot.typeIt") : undefined}>
              <AmountInput id="by-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            {picker}
          </div>
        )}
      </div>
      {ready && (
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
          {likely && (
            <section>
              <SectionTitle>{t("byshot.looksLike")}</SectionTitle>
              {row(likely, true)}
            </section>
          )}
          <section>
            <SectionTitle>{t(likely ? "byshot.someoneElse" : "byshot.who")}</SectionTitle>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("byshot.search")} aria-label={t("byshot.search")} className="pl-9" />
            </div>
            <div className="flex flex-col gap-2">
              {shown.filter((r) => r.memberId !== likely?.memberId || !!words).map((r) => row(r))}
              {!shown.length && <p className="p-4 text-center text-sm text-muted-foreground">{t("byshot.nobody")}</p>}
            </div>
          </section>
        </>
      )}
      {member && (
        <CollectDuesDialog
          key={member.memberId}
          memberId={member.memberId}
          memberName={member.name}
          duePaise={member.totalPaise}
          paid={{ paise, date: read?.date ?? null, reference: read?.reference ?? null }}
          onClose={() => setMember(null)}
          onDone={() => {
            rememberPayer(orgId, read?.payer ?? null, member.memberId);
            setDone((n) => n + 1);
            next();
          }}
        />
      )}
    </div>
  );
}
