"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, Banknote, Check, CloudOff, HandCoins, Search, Send, UsersRound, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MemberAvatar, SectionTitle } from "@/components/app/bits";
import { useMoney } from "@/components/app/currency";
import { FormNote } from "@/components/app/form-bits";
import { CollectDay, type DayRow, type DaySummary } from "@/features/collect-day/collect-day";
import { isTemporary } from "@/features/collect-day/queue";
import { MessageBox } from "@/features/members/whatsapp-reminders";
import { apiMutate } from "@/lib/api-client";
import type { MeetingMoney } from "@/lib/meeting-text";
import { hapticTap } from "@/lib/native-plugins";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";
import type { Meeting } from "./format";
import { afterSending, readWaiting, withWaiting, writeWaiting, type Marks, type Waiting } from "./marks";
import { MinutesDialog } from "./minutes-dialog";

type Step = "who" | "hapta" | "end";

interface Props {
  orgId: string;
  mandalName: string;
  meeting: Meeting;
  marks: Marks;
  lately: Record<string, { came: number; of: number }>;
  rows: DayRow[];
  /** what came in today; null when the meeting was on another day */
  summary: DaySummary | null;
  monthLabel: string;
  methods: string[];
  canManage: boolean;
  money: MeetingMoney | null;
  /** the ready message for the group */
  text: string;
}

/** Send the marks waiting on this phone, soon after the last tap, and again when the internet is back. */
function useMarks(orgId: string, meetingId: string, server: Marks) {
  const router = useRouter();
  const [waiting, setWaiting] = useState<Waiting>({});
  const [offline, setOffline] = useState(false);
  const now = useRef<Waiting>({});
  const sending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const put = useCallback(
    (w: Waiting) => {
      now.current = w;
      setWaiting(w);
      writeWaiting(meetingId, w);
    },
    [meetingId],
  );
  const sendLatest = useRef<() => void>(() => {});
  const send = useCallback(async () => {
    const sent = { ...now.current };
    const list = Object.entries(sent);
    if (sending.current || !list.length) return;
    sending.current = true;
    const r = await apiMutate({ path: `/orgs/${orgId}/meetings/${meetingId}/attendance`, body: { marks: list.map(([memberId, here]) => ({ memberId, here })) } }).catch(() => null);
    sending.current = false;
    if (!r || (!r.ok && isTemporary(r.code))) return setOffline(true);
    setOffline(false);
    if (!r.ok) toast.error(r.error);
    router.refresh();
    const left = afterSending(now.current, sent);
    // keep showing what was sent until the page has it (the refresh above brings it)
    now.current = left;
    writeWaiting(meetingId, left);
    if (Object.keys(left).length) timer.current = setTimeout(() => sendLatest.current(), 300);
  }, [orgId, meetingId, router]);
  useEffect(() => {
    sendLatest.current = () => void send();
  }, [send]);

  // the page now has the marks from the server: only what is still to be sent stays on top
  useEffect(() => {
    if (!sending.current) setWaiting({ ...now.current });
  }, [server]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- left on this phone from before (in the browser only)
    put(readWaiting(meetingId));
    const go = () => sendLatest.current();
    go();
    window.addEventListener("online", go);
    const id = window.setInterval(go, 20_000);
    return () => {
      window.removeEventListener("online", go);
      window.clearInterval(id);
      // leaving the page: don't wait for the timer
      clearTimeout(timer.current);
      go();
    };
  }, [meetingId, put]);

  const mark = (changes: Waiting) => {
    hapticTap();
    put({ ...now.current, ...changes });
    setWaiting((w) => ({ ...w, ...changes }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => sendLatest.current(), 700);
  };
  return { marks: useMemo(() => withWaiting(server, waiting), [server, waiting]), mark, offline };
}

/** Collection day inside the meeting: those who came first (as they were when it was opened), absent ones said so. */
function MeetingCollect({ rows, marks, ...rest }: { rows: DayRow[]; marks: Marks; orgId: string; mandalName: string; monthLabel: string; summary: DaySummary; methods: string[] }) {
  // the order it opened in: rows never move under a finger
  const [first] = useState(() => new Set(rows.filter((r) => marks[r.memberId] === false).map((r) => r.memberId)));
  const absent = useMemo(() => new Set(rows.filter((r) => marks[r.memberId] === false).map((r) => r.memberId)), [rows, marks]);
  const sorted = useMemo(() => [...rows].sort((a, b) => Number(first.has(a.memberId)) - Number(first.has(b.memberId))), [rows, first]);
  return <CollectDay {...rest} rows={sorted} absent={absent} />;
}

export function MeetingMode({ orgId, mandalName, meeting, marks: server, lately, rows, summary, monthLabel, methods, canManage, money: day, text }: Props) {
  const t = useT();
  const money = useMoney();
  const { marks, mark, offline } = useMarks(orgId, meeting._id, server);
  const [step, setStep] = useState<Step>("who");
  /** the hapta step is drawn from its first opening and then kept, so what was just paid stays shown */
  const [collected, setCollected] = useState(false);
  const [q, setQ] = useState("");
  const go = (s: Step) => {
    if (s === "hapta") setCollected(true);
    setStep(s);
    window.scrollTo({ top: 0 });
  };

  const here = rows.filter((r) => marks[r.memberId] === true).length;
  const left = rows.filter((r) => !(r.memberId in marks));
  const words = q.trim().toLowerCase();
  const shown = words ? rows.filter((r) => `${r.name} ${r.membershipNumber}`.toLowerCase().includes(words)) : rows;
  const away = rows.filter((r) => marks[r.memberId] === false);

  const steps: { key: Step; label: string; sub: string }[] = [
    { key: "who", label: t("mmode.attendance"), sub: `${here}/${rows.length}` },
    ...(summary ? [{ key: "hapta" as const, label: t("mmode.hapta"), sub: money.short(summary.totalPaise) }] : []),
    { key: "end", label: t("mmode.end"), sub: t("mmode.endSub") },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={t("mmode.title")} className={cn("sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-20 grid gap-1 rounded-2xl bg-muted p-1 lg:static", steps.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {steps.map((s) => (
          <button key={s.key} type="button" role="tab" id={`mm-tab-${s.key}`} aria-selected={step === s.key} aria-controls={`mm-${s.key}`} onClick={() => go(s.key)} className={cn("min-h-12 min-w-0 rounded-xl px-1 text-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50", step === s.key ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
            <span className="block truncate text-sm font-bold">{s.label}</span>
            <span className="block truncate text-xs tabular-nums">{s.sub}</span>
          </button>
        ))}
      </div>

      {offline && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-amber-500/10 p-3 text-sm ring-1 ring-amber-500/25">
          <CloudOff className="size-4 shrink-0 text-amber-700" /> {t("mmode.waiting")}
        </p>
      )}

      <section id="mm-who" role="tabpanel" aria-labelledby="mm-tab-who" hidden={step !== "who"} className="flex flex-col gap-3 [&[hidden]]:hidden">
        {left.length === rows.length && rows.length > 0 && <p className="text-sm text-muted-foreground">{t("mmode.hint")}</p>}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {left.length > 0 && (
            <Button type="button" variant="outline" onClick={() => mark(Object.fromEntries(left.map((r) => [r.memberId, true])))}>
              <Check /> {left.length === rows.length ? t("mmode.allHere") : t("mmode.restHere", { n: left.length })}
            </Button>
          )}
          {left.length > 0 && left.length < rows.length && (
            <Button type="button" variant="outline" onClick={() => mark(Object.fromEntries(left.map((r) => [r.memberId, false])))}>
              <X /> {t("mmode.restAway", { n: left.length })}
            </Button>
          )}
        </div>
        {rows.length > 12 && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("byshot.search")} aria-label={t("byshot.search")} className="pl-9" />
          </div>
        )}
        <ul className="flex flex-col divide-y divide-border/60 rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
          {shown.map((r) => {
            const m = marks[r.memberId];
            const l = lately[r.memberId];
            const set = (v: boolean) => mark({ [r.memberId]: m === v ? null : v });
            const btn = "flex size-11 shrink-0 items-center justify-center rounded-xl outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-5";
            return (
              <li key={r.memberId} className="flex min-h-15 items-center gap-2 px-3 py-1.5">
                <MemberAvatar name={r.name} />
                <span className="min-w-0 flex-1 pl-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  {l && <span className={cn("block text-xs", l.of >= 3 && l.came * 2 < l.of ? "font-semibold text-warning-ink" : "text-muted-foreground")}>{t("mmode.lately", { n: l.came, of: l.of })}</span>}
                </span>
                <button type="button" aria-pressed={m === true} aria-label={t("mmode.markHere", { name: r.name })} onClick={() => set(true)} className={cn(btn, m === true ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground")}>
                  <Check strokeWidth={3} />
                </button>
                <button type="button" aria-pressed={m === false} aria-label={t("mmode.markAway", { name: r.name })} onClick={() => set(false)} className={cn(btn, m === false ? "bg-rose-600 text-white" : "bg-muted text-muted-foreground")}>
                  <X strokeWidth={3} />
                </button>
              </li>
            );
          })}
          {!shown.length && <li className="p-5 text-center text-sm text-muted-foreground">{t("byshot.nobody")}</li>}
        </ul>
        <Button size="lg" className="h-12 rounded-2xl text-base" onClick={() => go(summary ? "hapta" : "end")}>
          {t(summary ? "mmode.toHapta" : "mmode.toEnd")} <ArrowRight />
        </Button>
      </section>

      {summary && (
        <section id="mm-hapta" role="tabpanel" aria-labelledby="mm-tab-hapta" hidden={step !== "hapta"} className="flex flex-col gap-4 [&[hidden]]:hidden">
          {collected && <MeetingCollect orgId={orgId} mandalName={mandalName} monthLabel={monthLabel} rows={rows} marks={marks} summary={summary} methods={methods} />}
          <Button size="lg" className="h-12 rounded-2xl text-base" onClick={() => go("end")}>
            {t("mmode.toEnd")} <ArrowRight />
          </Button>
        </section>
      )}

      <section id="mm-end" role="tabpanel" aria-labelledby="mm-tab-end" hidden={step !== "end"} className="flex flex-col gap-4 [&[hidden]]:hidden">
        <div className="grid grid-cols-2 gap-2.5">
          <Figure icon={<UsersRound />} label={t("mmode.here")} value={`${here}/${rows.length}`} />
          {day && <Figure icon={<HandCoins />} label={t("dsheet.in")} value={money.short(day.totals.inPaise)} />}
          {day?.owing && <Figure icon={<HandCoins />} label={t("mmode.stillToPay")} value={money.short(day.owing.totalPaise)} />}
          {day && <Figure icon={<Banknote />} label={t("mmode.cash")} value={money.short(day.cash.totalPaise)} />}
        </div>
        {left.length > 0 && <FormNote tone="warn">{t("mmode.notMarked", { n: left.length })}</FormNote>}
        {away.length > 0 && (
          <p className="text-sm">
            <b>{t("mmode.awayN", { n: away.length })}</b> {away.map((r) => r.name).join(", ")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {canManage && <MinutesDialog orgId={orgId} m={meeting} big />}
          <Link href={`/org/${orgId}/tools/cash-count`} className={buttonVariants({ variant: "outline", size: "lg" })}>
            <Banknote /> {t("mmode.count")}
          </Link>
        </div>
        <div className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">
          <SectionTitle>
            <span className="flex items-center gap-2">
              <Send className="size-4 text-emerald-700" /> {t("mmode.share")}
            </span>
          </SectionTitle>
          <p className="mb-3 text-sm text-muted-foreground">{t("mmode.shareDesc")}</p>
          <MessageBox text={text} />
        </div>
      </section>
    </div>
  );
}

function Figure({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]">
      <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground [&_svg]:size-4">
        {icon} {label}
      </span>
      <span className="mt-1 block text-xl font-bold tabular-nums">{value}</span>
    </div>
  );
}
