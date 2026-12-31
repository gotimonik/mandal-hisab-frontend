"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, HandCoins, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { linkUpadRequest } from "@/app/actions/api";

export interface LinkUpadLabels {
  title: string;
  sub: string;
  ask: string;
  amount: string;
  purpose: string;
  purposePh: string;
  send: string;
  cancel: string;
  back: string;
  sent: string;
  pending: string;
  approved: string;
  rejected: string;
  cancelled: string;
  takeBack: string;
  askAgain: string;
  badAmount: string;
}

/**
 * "Need upad?" on the member's private hisab page: they enter how much and why; the admins are
 * told and approve it in the app. While it waits they can take it back.
 */
export function LinkUpadRequest({ token, latest, labels: l, symbol }: { token: string; latest: { status: string; amount: string; purpose: string | null; when: string; reason: string | null; /** their place in the queue */ place?: string | null } | null; labels: LinkUpadLabels; symbol: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [key] = useState(() => `link-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const send = () =>
    start(async () => {
      setError(null);
      const clean = amount.replace(/[,\s₹]/g, "");
      if (!/^\d+(\.\d{1,2})?$/.test(clean) || Number(clean) <= 0) return setError(l.badAmount);
      const r = await linkUpadRequest(token, { amount: clean, purpose: purpose.trim() || undefined, idempotencyKey: key });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    });
  const takeBack = () =>
    start(async () => {
      const r = await linkUpadRequest(token, "cancel");
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  const waiting = latest?.status === "pending";
  const status = latest && { pending: l.pending, approved: l.approved, rejected: l.rejected, cancelled: l.cancelled }[latest.status as "pending"];

  return (
    <section className="rounded-[22px] bg-card p-[1.125rem] ring-1 ring-border">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-amber-500/15 text-amber-800">
          <HandCoins className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold">{l.title}</h2>
          <p className="text-[13px] text-muted-foreground">{l.sub}</p>
        </div>
      </div>

      {latest && status && (
        <div className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm ${latest.status === "approved" ? "bg-emerald-500/10 text-emerald-900" : latest.status === "rejected" ? "bg-rose-500/10 text-rose-900" : "bg-muted"}`}>
          {latest.status === "approved" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : latest.status === "rejected" ? <XCircle className="mt-0.5 size-4 shrink-0" /> : <Loader2 className={`mt-0.5 size-4 shrink-0 ${waiting ? "animate-spin" : "hidden"}`} />}
          <span className="min-w-0 flex-1">
            <b className="tabular-nums">{latest.amount}</b> · {status}
            {latest.place && <span className="block font-semibold">{latest.place}</span>}
            <span className="block text-xs opacity-75">
              {latest.when}
              {latest.purpose ? ` · ${latest.purpose}` : ""}
              {latest.reason ? ` · ${latest.reason}` : ""}
            </span>
          </span>
          {waiting && (
            <Button size="xs" variant="ghost" disabled={pending} onClick={() => window.confirm(l.takeBack + "?") && takeBack()}>
              {l.takeBack}
            </Button>
          )}
        </div>
      )}

      {!waiting &&
        (open ? (
          <div className="mt-3 flex flex-col gap-2.5">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {l.amount}
              <span className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">{symbol}</span>
                <Input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className="h-11 pl-7 text-lg font-bold tabular-nums" />
              </span>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {l.purpose}
              <Input value={purpose} maxLength={300} placeholder={l.purposePh} onChange={(e) => setPurpose(e.target.value)} />
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button className="flex-1" disabled={pending} onClick={send}>
                {pending && <Loader2 className="animate-spin" />} {l.send}
              </Button>
              <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
                {l.back}
              </Button>
            </div>
          </div>
        ) : (
          <Button className="mt-3 w-full" variant="outline" onClick={() => setOpen(true)}>
            <HandCoins /> {latest ? l.askAgain : l.ask}
          </Button>
        ))}
      {error && !open && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}
