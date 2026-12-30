"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, CheckCircle2, CloudOff, Loader2, Mic, MicOff, RefreshCw, Search, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/app/form-bits";
import { MemberAvatar } from "@/components/app/bits";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { useMoney } from "@/components/app/currency";
import { DuplicateNotice, isRepeat } from "@/components/app/duplicate-notice";
import { WaiveCheck } from "@/components/app/waive-check";
import { roundOff } from "@/lib/round-off";
import { apiRead } from "@/app/actions/api";
import { apiMutate } from "@/lib/api-client";
import { formatDate, newIdempotencyKey, paiseToRupeeInput, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/i18n/client";
import { methodLabel } from "@/i18n/labels";
import { addParts, entryParts, HOLD_MS, isHeld, isTemporary, NO_PARTS, partsLeft, partsTotal, readQueue, splitPayment, spokenAmount, stillToCount, writeQueue, type JustPaid, type Parts, type QueuedEntry } from "./queue";
import { useVoice, voiceErrorKey } from "./use-voice";
import { toPaise } from "@/features/opening-import/sheet";
import { hapticTap } from "@/lib/native-plugins";

const QUICK_METHOD = "mh:cday:method";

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
  /** interest already due (the rest is worked out for days still to come and can't be rounded off) */
  interestDuePaise?: number;
  totalPaise: number;
}

export interface DaySummary {
  date: string;
  totalPaise: number;
  count: number;
  members: number;
  byMethod: { method: string; amountPaise: number }[];
}

const dueParts = (r: DayRow): Parts => ({ hapta: r.haptaPaise + r.haptaEarlierPaise, interest: r.interestPaise + r.interestEarlierPaise, installment: r.installmentPaise + r.installmentEarlierPaise });

/** ok · saved on the phone · looks already recorded (ask) · refused */
type Recorded = { state: "ok" } | { state: "queued" } | { state: "repeat"; message: string } | { state: "error"; message: string };

/**
 * Collection day: one screen for the meeting. Tap a member (or say "Ramesh 500"), check the
 * amount, tap Paid — next member. Paid in full? "✓ Paid" on the row records it in one tap, with a
 * few seconds to undo (it waits in the phone's queue meanwhile, so it is never lost). The top shows what has come in today, by cash and UPI.
 * If the internet drops, entries wait on this phone and are sent when it's back.
 */
export function CollectDay({ orgId, mandalName, monthLabel, rows, summary, methods, absent }: { orgId: string; mandalName: string; monthLabel: string; rows: DayRow[]; summary: DaySummary; methods: string[]; /** meeting mode: members marked absent, said on their row */ absent?: Set<string> }) {
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [preset, setPreset] = useState<number | null>(null);
  /** collected on this screen today (shown on the row, and for the WhatsApp receipt) */
  const [paid, setPaid] = useState<Record<string, number>>({});
  /** recorded, but not yet in the amounts due shown on the page */
  const [just, setJust] = useState<Record<string, JustPaid>>({});
  const [queue, setQueue] = useState<QueuedEntry[]>([]);
  const [heard, setHeard] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const [, start] = useTransition();
  /** what one-tap Paid is taken as (cash / UPI), remembered on this phone */
  const [quickMethod, setQuickMethod] = useState(methods[0] ?? "cash");
  /** the order the list opened in: rows never move under a finger that is tapping Paid down the list */
  const [opened] = useState(() => new Map(rows.map((r) => [r.memberId, r.totalPaise > 0 ? 0 : 1])));
  useEffect(() => {
    try {
      const m = window.localStorage.getItem(QUICK_METHOD);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (m && methods.includes(m)) setQuickMethod(m);
    } catch {
      /* private mode */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // what is waiting on this phone from before (read after the first render: it's in the browser only)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQueue(readQueue(orgId));
  }, [orgId]);
  /** change what is waiting, starting from what is saved now (an entry may have been added meanwhile) */
  const changeQueue = useCallback(
    (fn: (q: QueuedEntry[]) => QueuedEntry[]) => {
      const next = fn(readQueue(orgId));
      setQueue(next);
      writeQueue(orgId, next);
    },
    [orgId],
  );
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const markPaid = useCallback((memberId: string, amountPaise: number, parts: Parts) => {
    const due = rowsRef.current.find((x) => x.memberId === memberId)?.totalPaise ?? 0;
    setPaid((p) => ({ ...p, [memberId]: (p[memberId] ?? 0) + amountPaise }));
    setJust((j) => ({ ...j, [memberId]: { due, parts: addParts(stillToCount(j[memberId], due), parts) } }));
  }, []);

  /** send what is waiting, one at a time; stops when the server can't be reached (still offline) */
  const flushing = useRef(false);
  const askedAgain = useRef(false);
  const flushLatest = useRef<() => void>(() => {});
  const flush = useCallback(() => {
    if (flushing.current) return void (askedAgain.current = true);
    const waiting = readQueue(orgId).filter((e) => !e.error && !isHeld(e));
    if (!waiting.length) return;
    flushing.current = true;
    askedAgain.current = false;
    startSend(async () => {
      let sent = 0;
      /** of those, the ones that had been waiting for the internet (one-tap ones already showed as paid) */
      let late = 0;
      let reached = true;
      try {
        for (const e of waiting) {
          const r = await apiMutate({ path: `/orgs/${orgId}/members/${e.memberId}/collect`, body: e.body });
          if (r.ok) {
            sent++;
            if (!e.holdUntil) late++;
            markPaid(e.memberId, e.amountPaise, entryParts(e));
            changeQueue((q) => q.filter((x) => x.key !== e.key));
          } else if (isTemporary(r.code)) {
            reached = false;
            break;
          } else {
            toast.error(t("cday.refused", { name: e.name, amount: money.fmt(e.amountPaise), error: r.error }));
            changeQueue((q) => q.map((x) => (x.key === e.key ? { ...x, error: r.error, repeat: isRepeat(r) } : x)));
          }
        }
      } catch {
        reached = false; // still no network
      } finally {
        flushing.current = false;
      }
      // couldn't be sent: from now on it is an entry waiting for the internet, like any other
      if (!reached) changeQueue((q) => q.map((x) => (x.holdUntil && !isHeld(x) ? { ...x, holdUntil: undefined } : x)));
      if (sent) {
        if (late) toast.success(t("cday.sent", { n: late }));
        router.refresh();
      }
      // another one-tap Paid came due while these were being sent
      if (reached && askedAgain.current) flushLatest.current();
    });
  }, [orgId, router, changeQueue, markPaid, t, money]);
  useEffect(() => {
    flushLatest.current = flush;
  }, [flush]);

  useEffect(() => {
    flush();
    window.addEventListener("online", flush);
    const id = window.setInterval(flush, 30_000);
    return () => {
      window.removeEventListener("online", flush);
      window.clearInterval(id);
    };
  }, [flush]);

  const waitingFor = useMemo(() => {
    const m = new Map<string, { amount: number; parts: Parts }>();
    for (const e of queue) {
      if (e.error) continue;
      const w = m.get(e.memberId) ?? { amount: 0, parts: NO_PARTS };
      m.set(e.memberId, { amount: w.amount + e.amountPaise, parts: addParts(w.parts, entryParts(e)) });
    }
    return m;
  }, [queue]);
  const queuedFor = (id: string) => waitingFor.get(id)?.amount ?? 0;

  /** what is left to pay, part by part, counting each payment once */
  const left = (r: DayRow): Parts => partsLeft(dueParts(r), addParts(stillToCount(just[r.memberId], r.totalPaise), waitingFor.get(r.memberId)?.parts ?? NO_PARTS));
  const owing = (r: DayRow) => partsTotal(left(r));
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => showAll || owing(r) > 0 || paid[r.memberId] || waitingFor.has(r.memberId))
      .filter((r) => !needle || `${r.name} ${r.membershipNumber} ${r.phone ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => (opened.get(a.memberId) ?? 1) - (opened.get(b.memberId) ?? 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, showAll, paid, just, waitingFor]);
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

  /** the key of an entry not finished yet: pressing Paid again after a failure is the same entry */
  const keys = useRef(new Map<string, { sig: string; key: string }>());
  const entryFor = (r: DayRow, amountPaise: number, method: string, reference: string, key: string, confirmDuplicate: boolean, waive: number) => {
    // only what is still left: a second entry never pays the same dues again
    const due = left(r);
    const parts = splitPayment(amountPaise, { ...due, interest: due.interest - waive });
    const body = {
      hapta: paiseToRupeeInput(parts.hapta) || "0",
      interest: paiseToRupeeInput(parts.interest) || "0",
      interestWaive: waive ? paiseToRupeeInput(waive) : undefined,
      installment: paiseToRupeeInput(parts.installment) || "0",
      date: todayISO(),
      method,
      reference: reference.trim() || undefined,
      idempotencyKey: key,
      confirmDuplicate: confirmDuplicate || undefined,
    };
    const entry: QueuedEntry = { key, memberId: r.memberId, name: r.name, amountPaise, method, body, at: new Date().toISOString() };
    return { parts, body, entry };
  };

  /** "✓ Paid" on a row: all that is owed, in one tap. Sent after a few seconds unless undone. */
  const quickPay = (r: DayRow) => {
    const amount = owing(r);
    if (amount <= 0) return;
    hapticTap();
    setOpenId(null);
    const { entry } = entryFor(r, amount, quickMethod, "", newIdempotencyKey("cday"), false, 0);
    changeQueue((q) => [...q, { ...entry, holdUntil: Date.now() + HOLD_MS }]);
    window.setTimeout(() => flushLatest.current(), HOLD_MS + 50);
  };
  const undo = (e: QueuedEntry) => {
    // being sent, or sent: too late to simply forget it
    if (!readQueue(orgId).some((x) => x.key === e.key && isHeld(x))) return void toast.error(t("go.tooLate"));
    changeQueue((q) => q.filter((x) => x.key !== e.key));
    toast(t("go.undone", { name: e.name }));
  };

  const record = (r: DayRow, amountPaise: number, method: string, reference: string, confirmDuplicate = false, waive = 0) => {
    const sig = `${waive}|${amountPaise}|${method}|${reference.trim()}`;
    const open = keys.current.get(r.memberId);
    const key = open?.sig === sig ? open.key : newIdempotencyKey("cday");
    keys.current.set(r.memberId, { sig, key });
    const done = () => keys.current.delete(r.memberId);
    const { parts, body, entry } = entryFor(r, amountPaise, method, reference, key, confirmDuplicate, waive);
    return new Promise<Recorded>((resolve) => {
      const keep = () => {
        changeQueue((q) => [...q.filter((x) => x.key !== key), entry]);
        done();
        resolve({ state: "queued" });
      };
      startSend(async () => {
        if (typeof navigator !== "undefined" && !navigator.onLine) return keep();
        try {
          const res = await apiMutate({ path: `/orgs/${orgId}/members/${r.memberId}/collect`, body });
          if (!res.ok) {
            if (isRepeat(res)) return resolve({ state: "repeat", message: res.error });
            // no proper answer: it may be recorded already, so it is sent again with the same key
            if (isTemporary(res.code) && res.code !== "UNAUTHORIZED") return keep();
            return resolve({ state: "error", message: res.error });
          }
          done();
          markPaid(r.memberId, amountPaise, { ...parts, interest: parts.interest + waive });
          router.refresh();
          resolve({ state: "ok" });
        } catch {
          keep();
        }
      });
    });
  };

  // one-tap entries show Undo on their own row until they are sent
  const waiting = queue.filter((e) => !e.error && !e.holdUntil);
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
            <div key={e.key} className="flex flex-wrap items-center gap-2 text-rose-800 dark:text-rose-200">
              <span className="min-w-0 flex-1 basis-56">{t("cday.refused", { name: e.name, amount: money.fmt(e.amountPaise), error: e.error ?? "" })}</span>
              {e.repeat && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    changeQueue((q) => q.map((x) => (x.key === e.key ? { ...x, error: undefined, repeat: undefined, body: { ...x.body, confirmDuplicate: true } } : x)));
                    flush();
                  }}
                >
                  {t("collect.recordSecond")}
                </Button>
              )}
              <Button size="xs" variant="ghost" aria-label={t("cday.dismiss")} onClick={() => changeQueue((q) => q.filter((x) => x.key !== e.key))}>
                <X /> {e.repeat && t("cday.dismiss")}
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

      {/* what one tap on "✓ Paid" means */}
      {methods.length > 1 && leftCount > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span className="text-muted-foreground">{t("go.quickBy")}</span>
          <div role="radiogroup" aria-label={t("go.quickBy")} className="flex gap-1 rounded-xl bg-muted p-1">
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={quickMethod === m}
                onClick={() => {
                  setQuickMethod(m);
                  try {
                    window.localStorage.setItem(QUICK_METHOD, m);
                  } catch {
                    /* not remembered */
                  }
                }}
                className={cn("min-h-9 rounded-lg px-3.5 font-semibold", quickMethod === m ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}
              >
                {methodLabel(t, m)}
              </button>
            ))}
          </div>
        </div>
      )}
      {leftCount > 0 && <p className="-mt-1 text-xs text-muted-foreground">{t("go.quickHint")}</p>}

      <ul className="flex flex-col gap-2">
        {shown.length === 0 && <li className="rounded-2xl bg-emerald-500/10 p-6 text-center text-sm font-medium text-emerald-800 ring-1 ring-emerald-500/20 dark:text-emerald-200">{t("cday.allDone")}</li>}
        {shown.map((r) => (
          <DayRowItem
            key={r.memberId}
            r={r}
            absent={absent?.has(r.memberId)}
            owing={owing(r)}
            left={left(r)}
            paidNow={paid[r.memberId] ?? 0}
            queued={queuedFor(r.memberId)}
            held={queue.find((e) => e.memberId === r.memberId && !e.error && !!e.holdUntil)}
            onQuick={() => quickPay(r)}
            onUndo={undo}
            firstMethod={quickMethod}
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
  absent = false,
  owing,
  left,
  paidNow,
  queued,
  held,
  onQuick,
  onUndo,
  firstMethod,
  open,
  preset,
  onToggle,
  methods,
  mandalName,
  onRecord,
  onDone,
}: {
  r: DayRow;
  absent?: boolean;
  owing: number;
  left: Parts;
  paidNow: number;
  queued: number;
  /** a one-tap Paid that can still be undone (or is just being sent) */
  held?: QueuedEntry;
  onQuick: () => void;
  onUndo: (e: QueuedEntry) => void;
  firstMethod: string;
  open: boolean;
  preset: number | null;
  onToggle: () => void;
  methods: string[];
  mandalName: string;
  onRecord: (r: DayRow, amountPaise: number, method: string, reference: string, confirmDuplicate?: boolean, waive?: number) => Promise<Recorded>;
  onDone: () => void;
}) {
  const t = useT();
  const money = useMoney();
  const [amount, setAmount] = useState(paiseToRupeeInput(preset ?? owing));
  const [method, setMethod] = useState(firstMethod);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [waiveOn, setWaiveOn] = useState(false);
  const [repeat, setRepeat] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // a spoken amount opens the row with it filled in
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAmount(paiseToRupeeInput(preset ?? owing));
      setMethod(firstMethod);
      setReference("");
      setWaiveOn(false);
      setRepeat(null);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset]);
  const p = toPaise(amount);
  // the odd rupees of the interest can be let off when all that is due is collected
  const round = left.interest > 0 && left.interest === r.interestDuePaise ? roundOff(left.interest) : null;
  const waive = waiveOn && round && p === owing - round.waivePaise ? round.waivePaise : 0;
  const earlier = r.haptaEarlierPaise + r.interestEarlierPaise + r.installmentEarlierPaise;
  const received = paidNow + queued;

  const submit = async (confirmDuplicate = false) => {
    if (!p || p <= 0) return setError(t("cday.enterAmount"));
    setBusy(true);
    setError(null);
    const res = await onRecord(r, p, method, reference, confirmDuplicate, waive);
    setBusy(false);
    setRepeat(res.state === "repeat" ? res.message : null);
    if (res.state === "ok") {
      toast.success(t("cday.recorded", { name: r.name, amount: money.fmt(p) }));
      onDone();
    } else if (res.state === "queued") {
      toast(t("cday.queued", { name: r.name }));
      onDone();
    } else if (res.state === "error") setError(res.message);
  };

  return (
    <li className={cn("rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]", open && "ring-2 ring-primary/40")}>
      <div className="flex items-center gap-2 pr-3">
      <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left" aria-expanded={open}>
        <MemberAvatar name={r.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{r.name}</span>
          <span className="block text-xs text-muted-foreground">
            {r.membershipNumber}
            {absent && <b className="font-semibold text-foreground"> · {t("mmode.away")}</b>}
            {earlier > 0 && <span className="text-rose-700 dark:text-rose-300"> · {t("cday.earlier", { amount: money.short(earlier) })}</span>}
          </span>
        </span>
        {owing > 0 ? (
          <span className="shrink-0 text-base font-bold tabular-nums">{money.short(owing)}</span>
        ) : received > 0 ? (
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            {queued > 0 && !held ? <CloudOff className="size-4 text-amber-600" /> : <CheckCircle2 className="size-4" />} {money.short(received)}
          </span>
        ) : (
          <span className="shrink-0 text-xs text-emerald-700 dark:text-emerald-300">{t("cday.nothingDue")}</span>
        )}
      </button>
      {held ? (
        <Button type="button" variant="outline" className="h-10 md:h-10" onClick={() => onUndo(held)}>
          <Undo2 /> {t("go.undo")}
        </Button>
      ) : (
        owing > 0 &&
        !open && (
          <Button type="button" className="h-10 md:h-10" aria-label={t("go.quickPaidX", { name: r.name, amount: money.fmt(owing) })} onClick={onQuick}>
            <Check strokeWidth={3} /> {t("go.quickPaid")}
          </Button>
        )
      )}
      </div>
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
            {left.hapta > 0 && <li>{t("cday.partHapta", { amount: money.fmt(left.hapta) })}</li>}
            {left.interest > 0 && <li>{t("cday.partInterest", { amount: money.fmt(left.interest) })}</li>}
            {left.installment > 0 && <li>{t("cday.partInstallment", { amount: money.fmt(left.installment) })}</li>}
          </ul>
          <AmountInput aria-label={t("cday.amount")} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 text-lg font-bold" autoFocus />
          {round && (
            <WaiveCheck
              duePaise={left.interest}
              checked={waive > 0}
              onChange={(on) => {
                setWaiveOn(on);
                setAmount(paiseToRupeeInput(on ? owing - round.waivePaise : owing));
              }}
            />
          )}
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
          {repeat ? (
            <DuplicateNotice message={repeat} pending={busy} onBack={() => setRepeat(null)} onConfirm={() => submit(true)} />
          ) : (
            <Button size="lg" className="h-12 rounded-2xl text-base" disabled={busy} onClick={() => submit()}>
              {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {t("cday.paid", { amount: p ? money.fmt(p) : "" })}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
