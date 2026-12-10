"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, CloudOff, Loader2, Mic, MicOff, RefreshCw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/app/form-bits";
import { MemberAvatar } from "@/components/app/bits";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { useMoney } from "@/components/app/currency";
import { apiMutate, apiRead } from "@/app/actions/api";
import { formatDate, newIdempotencyKey, paiseToRupeeInput, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/i18n/client";
import { methodLabel } from "@/i18n/labels";
import { readQueue, splitPayment, spokenAmount, writeQueue, type QueuedEntry } from "./queue";
import { useVoice, voiceErrorKey } from "./use-voice";
import { toPaise } from "@/features/opening-import/sheet";

export interface DayRow {
  memberId: string;
  membershipNumber: string;
  name: string;
  phone: string | null;
  haptaPaise: number;
  interestPaise: number;
  installmentPaise: number;
  haptaEarlierPaise: number;
  interestEarlierPaise: number;
  installmentEarlierPaise: number;
  totalPaise: number;
}

export interface DaySummary {
  date: string;
  totalPaise: number;
  count: number;
  members: number;
  byMethod: { method: string; amountPaise: number }[];
}

/**
 * Collection day: one screen for the meeting. Tap a member (or say "Ramesh 500"), check the
 * amount, tap Paid — next member. The top shows what has come in today, by cash and UPI.
 * If the internet drops, entries wait on this phone and are sent when it's back.
 */
export function CollectDay({ orgId, mandalName, monthLabel, rows, summary, methods }: { orgId: string; mandalName: string; monthLabel: string; rows: DayRow[]; summary: DaySummary; methods: string[] }) {
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [preset, setPreset] = useState<number | null>(null);
  const [paid, setPaid] = useState<Record<string, number>>({});
  const [queue, setQueue] = useState<QueuedEntry[]>([]);
  const [heard, setHeard] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const [, start] = useTransition();

  useEffect(() => {
    // what is waiting on this phone from before (read after the first render: it's in the browser only)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQueue(readQueue(orgId));
  }, [orgId]);
  const saveQueue = useCallback(
    (next: QueuedEntry[]) => {
      setQueue(next);
      writeQueue(orgId, next);
    },
    [orgId],
  );

  /** send what is waiting; stops at the first network failure (still offline) */
  const flush = useCallback(() => {
    const waiting = readQueue(orgId);
    if (!waiting.some((e) => !e.error)) return;
    startSend(async () => {
      let left = [...waiting];
      for (const e of waiting) {
        if (e.error) continue;
        try {
          const r = await apiMutate({ path: `/orgs/${orgId}/members/${e.memberId}/collect`, body: e.body });
          left = r.ok ? left.filter((x) => x.key !== e.key) : left.map((x) => (x.key === e.key ? { ...x, error: r.error } : x));
        } catch {
          break; // still no network
        }
      }
      saveQueue(left);
      if (left.length < waiting.length) {
        toast.success(t("cday.sent", { n: waiting.length - left.length }));
        router.refresh();
      }
    });
  }, [orgId, router, saveQueue, t]);

  useEffect(() => {
    flush();
    window.addEventListener("online", flush);
    const id = window.setInterval(flush, 30_000);
    return () => {
      window.removeEventListener("online", flush);
      window.clearInterval(id);
    };
  }, [flush]);

  const queuedFor = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of queue) if (!e.error) m.set(e.memberId, (m.get(e.memberId) ?? 0) + e.amountPaise);
    return m;
  }, [queue]);

  const owing = (r: DayRow) => Math.max(0, r.totalPaise - (paid[r.memberId] ?? 0) - (queuedFor.get(r.memberId) ?? 0));
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => showAll || owing(r) > 0 || paid[r.memberId] || queuedFor.has(r.memberId))
      .filter((r) => !needle || `${r.name} ${r.membershipNumber} ${r.phone ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(owing(b) > 0) - Number(owing(a) > 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, showAll, paid, queuedFor]);
  const leftCount = rows.filter((r) => owing(r) > 0).length;
  const leftPaise = rows.reduce((s, r) => s + owing(r), 0);

  /* --- voice: "Ramesh 500" → open Ramesh with 500 */
  const onHeard = useCallback(
    (text: string) => {
      setHeard(text);
      const amount = spokenAmount(text);
      start(async () => {
        const r = await apiRead<{ matches: { memberId: string; score: number }[] }>(`/orgs/${orgId}/members-voice-match?q=${encodeURIComponent(text)}`);
        const m = r.ok ? r.data.matches : [];
        const best = m[0] && (m.length === 1 || m[0].score > m[1].score) ? rows.find((x) => x.memberId === m[0].memberId) : undefined;
        if (best) {
          setQ("");
          setOpenId(best.memberId);
          setPreset(amount);
        } else {
          setQ(text.replace(/[0-9०-९૦-૯,.₹]+/g, "").trim());
          toast(t("cday.pickOne"));
        }
      });
    },
    [orgId, rows, t],
  );
  const voice = useVoice(lang, onHeard);

  const record = (r: DayRow, amountPaise: number, method: string, reference: string) => {
    const due = { hapta: r.haptaPaise + r.haptaEarlierPaise, interest: r.interestPaise + r.interestEarlierPaise, installment: r.installmentPaise + r.installmentEarlierPaise };
    const s = splitPayment(amountPaise, due);
    const body = {
      hapta: paiseToRupeeInput(s.hapta) || "0",
      interest: paiseToRupeeInput(s.interest) || "0",
      installment: paiseToRupeeInput(s.installment) || "0",
      date: todayISO(),
      method,
      reference: reference.trim() || undefined,
      idempotencyKey: newIdempotencyKey("cday"),
    };
    const entry: QueuedEntry = { key: body.idempotencyKey, memberId: r.memberId, name: r.name, amountPaise, method, body, at: new Date().toISOString() };
    return new Promise<"ok" | "queued" | string>((resolve) => {
      startSend(async () => {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          saveQueue([...readQueue(orgId), entry]);
          return resolve("queued");
        }
        try {
          const res = await apiMutate({ path: `/orgs/${orgId}/members/${r.memberId}/collect`, body });
          if (!res.ok) return resolve(res.error);
          setPaid((p) => ({ ...p, [r.memberId]: (p[r.memberId] ?? 0) + amountPaise }));
          router.refresh();
          resolve("ok");
        } catch {
          saveQueue([...readQueue(orgId), entry]);
          resolve("queued");
        }
      });
    });
  };

  const waiting = queue.filter((e) => !e.error);
  const refused = queue.filter((e) => e.error);

  return (
    <div className="flex flex-col gap-4">
      {/* today so far */}
      <section className="bg-hero relative overflow-hidden rounded-3xl p-4 text-white shadow-lg shadow-indigo-950/20 sm:p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-white/80">{t("cday.today")}</p>
            <p className="text-3xl font-extrabold tabular-nums">{money.short(summary.totalPaise)}</p>
            <p className="text-xs text-white/80">{t("cday.fromN", { n: summary.members, receipts: summary.count })}</p>
          </div>
          <div className="text-right text-xs text-white/85">
            {summary.byMethod.map((m) => (
              <p key={m.method}>
                {methodLabel(t, m.method)} <b className="tabular-nums">{money.short(m.amountPaise)}</b>
              </p>
            ))}
          </div>
        </div>
        <p className="mt-3 rounded-2xl bg-white/12 px-3 py-2 text-sm">{t("cday.left", { n: leftCount, amount: money.short(leftPaise), month: monthLabel })}</p>
      </section>

      {(waiting.length > 0 || refused.length > 0) && (
        <section className="flex flex-col gap-2 rounded-2xl bg-amber-500/10 p-3 text-sm ring-1 ring-amber-500/25">
          {waiting.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <CloudOff className="size-4 text-amber-700" />
              <span className="min-w-0 flex-1">{t("cday.waiting", { n: waiting.length, amount: money.short(waiting.reduce((s, e) => s + e.amountPaise, 0)) })}</span>
              <Button size="sm" variant="outline" onClick={flush} disabled={sending}>
                {sending ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t("cday.sendNow")}
              </Button>
            </div>
          )}
          {refused.map((e) => (
            <div key={e.key} className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
              <span className="min-w-0 flex-1">{t("cday.refused", { name: e.name, amount: money.fmt(e.amountPaise), error: e.error ?? "" })}</span>
              <Button size="xs" variant="ghost" aria-label={t("cday.dismiss")} onClick={() => saveQueue(queue.filter((x) => x.key !== e.key))}>
                <X />
              </Button>
            </div>
          ))}
        </section>
      )}

      {/* find a member: type or say it */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("cday.searchPh")} aria-label={t("cday.searchPh")} className="pl-9" />
        </div>
        {voice.supported && (
          <Button size="icon" variant={voice.listening ? "default" : "outline"} aria-label={voice.listening ? t("cday.stopVoice") : t("cday.voice")} onClick={voice.listening ? voice.stop : voice.start} className={cn(voice.listening && "animate-pulse")}>
            {voice.listening ? <MicOff /> : <Mic />}
          </Button>
        )}
      </div>
      {voice.supported && <p className="-mt-2 text-xs text-muted-foreground">{voice.listening ? t(voice.englishOnly ? "cday.listeningEn" : "cday.listening") : voiceErrorKey(voice.error) ? t(`ph.entry.${voiceErrorKey(voice.error)!}`) : heard ? t("cday.heard", { text: heard }) : t(voice.englishOnly ? "cday.voiceHintEn" : "cday.voiceHint")}</p>}

      <div className="flex gap-2">
        <Button size="sm" variant={showAll ? "outline" : "default"} onClick={() => setShowAll(false)}>
          {t("cday.toCollect", { n: leftCount })}
        </Button>
        <Button size="sm" variant={showAll ? "default" : "outline"} onClick={() => setShowAll(true)}>
          {t("cday.all", { n: rows.length })}
        </Button>
      </div>

      <ul className="flex flex-col gap-2">
        {shown.length === 0 && <li className="rounded-2xl bg-emerald-500/10 p-6 text-center text-sm font-medium text-emerald-800 ring-1 ring-emerald-500/20 dark:text-emerald-200">{t("cday.allDone")}</li>}
        {shown.map((r) => (
          <DayRowItem
            key={r.memberId}
            r={r}
            owing={owing(r)}
            paidNow={paid[r.memberId] ?? 0}
            queued={queuedFor.get(r.memberId) ?? 0}
            open={openId === r.memberId}
            preset={openId === r.memberId ? preset : null}
            onToggle={() => {
              setOpenId(openId === r.memberId ? null : r.memberId);
              setPreset(null);
            }}
            methods={methods}
            mandalName={mandalName}
            onRecord={record}
            onDone={() => setOpenId(null)}
          />
        ))}
      </ul>
    </div>
  );
}

function DayRowItem({
  r,
  owing,
  paidNow,
  queued,
  open,
  preset,
  onToggle,
  methods,
  mandalName,
  onRecord,
  onDone,
}: {
  r: DayRow;
  owing: number;
  paidNow: number;
  queued: number;
  open: boolean;
  preset: number | null;
  onToggle: () => void;
  methods: string[];
  mandalName: string;
  onRecord: (r: DayRow, amountPaise: number, method: string, reference: string) => Promise<"ok" | "queued" | string>;
  onDone: () => void;
}) {
  const t = useT();
  const money = useMoney();
  const [amount, setAmount] = useState(paiseToRupeeInput(preset ?? owing));
  const [method, setMethod] = useState(methods[0] ?? "cash");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // a spoken amount opens the row with it filled in
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setAmount(paiseToRupeeInput(preset ?? owing));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset]);
  const p = toPaise(amount);
  const earlier = r.haptaEarlierPaise + r.interestEarlierPaise + r.installmentEarlierPaise;
  const received = paidNow + queued;

  const submit = async () => {
    if (!p || p <= 0) return setError(t("cday.enterAmount"));
    setBusy(true);
    setError(null);
    const res = await onRecord(r, p, method, reference);
    setBusy(false);
    if (res === "ok") {
      toast.success(t("cday.recorded", { name: r.name, amount: money.fmt(p) }));
      onDone();
    } else if (res === "queued") {
      toast(t("cday.queued", { name: r.name }));
      onDone();
    } else setError(res);
  };

  return (
    <li className={cn("rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]", open && "ring-2 ring-primary/40")}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={open}>
        <MemberAvatar name={r.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{r.name}</span>
          <span className="block text-xs text-muted-foreground">
            {r.membershipNumber}
            {earlier > 0 && <span className="text-rose-700 dark:text-rose-300"> · {t("cday.earlier", { amount: money.short(earlier) })}</span>}
          </span>
        </span>
        {owing > 0 ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary tabular-nums">{money.short(owing)}</span>
        ) : received > 0 ? (
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            {queued > 0 ? <CloudOff className="size-4 text-amber-600" /> : <CheckCircle2 className="size-4" />} {money.short(received)}
          </span>
        ) : (
          <span className="shrink-0 text-xs text-emerald-700 dark:text-emerald-300">{t("cday.nothingDue")}</span>
        )}
      </button>
      {paidNow > 0 && !open && (
        <div className="-mt-1 flex justify-end px-3 pb-2">
          <WhatsAppButton
            size="xs"
            variant="ghost"
            phone={r.phone}
            label={t("cday.sendReceipt")}
            text={t("cday.paidText", { name: r.name, mandal: mandalName, amount: money.fmt(paidNow), date: formatDate(todayISO()) })}
          />
        </div>
      )}
      {open && (
        <div className="flex flex-col gap-3 border-t px-3 pt-3 pb-3">
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3">
            {r.haptaPaise + r.haptaEarlierPaise > 0 && <li>{t("cday.partHapta", { amount: money.fmt(r.haptaPaise + r.haptaEarlierPaise) })}</li>}
            {r.interestPaise + r.interestEarlierPaise > 0 && <li>{t("cday.partInterest", { amount: money.fmt(r.interestPaise + r.interestEarlierPaise) })}</li>}
            {r.installmentPaise + r.installmentEarlierPaise > 0 && <li>{t("cday.partInstallment", { amount: money.fmt(r.installmentPaise + r.installmentEarlierPaise) })}</li>}
          </ul>
          <AmountInput aria-label={t("cday.amount")} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 text-lg font-bold" autoFocus />
          {methods.length > 1 && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("cday.method")}>
              {methods.map((m) => (
                <Button key={m} type="button" role="radio" aria-checked={method === m} variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>
                  {methodLabel(t, m)}
                </Button>
              ))}
            </div>
          )}
          {method === "upi" && <Input value={reference} onChange={(e) => setReference(e.target.value)} inputMode="numeric" placeholder={t("cday.utr")} aria-label={t("cday.utr")} />}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button size="lg" className="h-12 rounded-2xl text-base" disabled={busy} onClick={submit}>
            {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {t("cday.paid", { amount: p ? money.fmt(p) : "" })}
          </Button>
        </div>
      )}
    </li>
  );
}
