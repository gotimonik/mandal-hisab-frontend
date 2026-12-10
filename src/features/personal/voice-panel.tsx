"use client";

import { Check, Loader2, Mic, RotateCcw, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/app/money";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { VoicePhase } from "@/features/collect-day/use-voice";
import { voiceErrorKey } from "@/features/collect-day/use-voice";

/** What voice filled in, shown back so the person can check it before saving. */
export interface VoiceResult {
  /** what the phone heard */
  text: string;
  amountPaise: number | null;
  type: "expense" | "income";
  /** the category it understood (null: not said — pick below) */
  category: string | null;
  /** the wallet it understood (null: the usual one stays) */
  wallet: string | null;
  /** the wallet that stays when none was said */
  usualWallet: string | null;
}

/**
 * Add by voice, step by step: listening (the words as they're said), working it out, then what
 * was understood — each part marked heard, or left to pick — with Try again and Clear.
 */
export function VoicePanel({
  phase,
  heard,
  error,
  englishOnly,
  result,
  onDone,
  onCancel,
  onRetry,
  onClear,
}: {
  phase: VoicePhase;
  heard: string;
  error: string | null;
  englishOnly: boolean;
  result: VoiceResult | null;
  onDone: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onClear: () => void;
}) {
  const t = useT();
  const errorKey = voiceErrorKey(error);
  const noSpeech = error === "no-speech";

  if (phase === "listening" || phase === "thinking") {
    const thinking = phase === "thinking";
    return (
      <div role="status" aria-live="polite" className="w-full rounded-2xl bg-primary/[0.06] p-3.5 text-left ring-1 ring-primary/20">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            {thinking ? <Loader2 className="size-5 animate-spin" /> : <VoiceBars />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{thinking ? t("ph.entry.voiceThinking") : t("ph.entry.voiceSpeakNow")}</p>
            <p className={cn("truncate text-sm", heard ? "font-medium text-foreground" : "text-muted-foreground")}>{heard ? `“${heard}”` : t(englishOnly ? "ph.entry.voiceExampleEn" : "ph.entry.voiceExample")}</p>
          </div>
        </div>
        {!thinking && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={onCancel}>
              <X /> {t("ph.entry.voiceCancel")}
            </Button>
            <Button type="button" className="h-10 rounded-xl" onClick={onDone}>
              <Check /> {t("ph.entry.voiceDone")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  if (result) {
    const missingAmount = !result.amountPaise;
    return (
      <div role="status" aria-live="polite" className={cn("w-full rounded-2xl p-3.5 text-left ring-1", missingAmount ? "bg-amber-500/[0.08] ring-amber-500/30" : "bg-emerald-500/[0.06] ring-emerald-500/25")}>
        <p className="text-xs text-muted-foreground">
          {t("ph.entry.voiceHeardLabel")} <span className="font-medium text-foreground">“{result.text}”</span>
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Chip ok={!missingAmount} label={t("ph.entry.howMuch")}>
            {missingAmount ? t("ph.entry.voicePickAmount") : <Money short paise={result.amountPaise} />}
          </Chip>
          <Chip ok label={t("ph.entry.voiceKind")}>
            {t(`ph.entry.kind.${result.type}`)}
          </Chip>
          <Chip ok={!!result.category} label={t("ph.entry.whatFor")}>
            {result.category ?? t("ph.entry.voicePickCategory")}
          </Chip>
          {(result.wallet || result.usualWallet) && (
            <Chip ok={!!result.wallet} soft={!result.wallet} label={t(result.type === "income" ? "ph.entry.receivedIn" : "ph.entry.paidFrom")}>
              {result.wallet ?? t("ph.entry.voiceUsual", { name: result.usualWallet ?? "" })}
            </Chip>
          )}
        </div>
        <p className="mt-2.5 text-xs text-muted-foreground">{missingAmount ? t("ph.entry.voiceNoAmount") : t("ph.entry.voiceCheck")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={onClear}>
            <Undo2 /> {t("ph.entry.voiceClear")}
          </Button>
          <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={onRetry}>
            <RotateCcw /> {t("ph.entry.voiceRetry")}
          </Button>
        </div>
      </div>
    );
  }

  if (errorKey || noSpeech) {
    return (
      <div role="alert" className="flex w-full items-center gap-3 rounded-2xl bg-amber-500/[0.08] p-3 text-left ring-1 ring-amber-500/30">
        <p className="min-w-0 flex-1 text-sm text-amber-900">{errorKey ? t(`ph.entry.${errorKey}`) : t("ph.entry.voiceNothing")}</p>
        {!errorKey || errorKey === "voiceErrNetwork" ? (
          <Button type="button" size="sm" variant="outline" className="shrink-0 rounded-xl" onClick={onRetry}>
            <Mic /> {t("ph.entry.voiceRetry")}
          </Button>
        ) : null}
      </div>
    );
  }
  return null;
}

/** One part of what voice understood: heard (a tick), or left for the person to pick. */
function Chip({ ok, soft = false, label, children }: { ok: boolean; soft?: boolean; label: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm",
        ok ? "bg-card font-semibold shadow-sm ring-1 ring-foreground/10" : soft ? "bg-card/60 text-muted-foreground ring-1 ring-dashed ring-foreground/15" : "border border-dashed border-amber-500/60 bg-amber-500/10 font-medium text-amber-900",
      )}
    >
      <span className="sr-only">{label}: </span>
      {ok && <Check className="size-3.5 shrink-0 text-emerald-600" />}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Five bars moving while the mic listens (still when motion is reduced). */
function VoiceBars() {
  return (
    <span aria-hidden className="flex h-5 items-center gap-[3px]">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="voice-bar w-[3px] rounded-full bg-current" style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
    </span>
  );
}
