"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { BellRing, Loader2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/app/native-select";
import { deliver } from "@/components/app/share-document";
import { useLang, useT } from "@/i18n/client";
import { monthName, type T } from "@/i18n/core";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { categoryName, type Overview } from "./types";
import { localMutate } from "./offline/store";

/**
 * A month's hisab as a picture to share (WhatsApp status, family group): money in, spent, saved,
 * where it went and how it compares with the month before. Drawn on a canvas on the phone, in the
 * app's language, so it works offline and nothing leaves the phone until the person shares it.
 */

const W = 1080;
const H = 1350;
const FONT = `"Noto Sans Gujarati", "Noto Sans Devanagari", "Noto Sans", system-ui, -apple-system, "Segoe UI", sans-serif`;
const BAR = ["#10b981", "#6366f1", "#f59e0b", "#ec4899", "#0ea5e9"];

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Fit text into a width by trimming with "…". */
function fit(g: CanvasRenderingContext2D, s: string, w: number) {
  if (g.measureText(s).width <= w) return s;
  let out = s;
  while (out.length > 1 && g.measureText(`${out}…`).width > w) out = out.slice(0, -1);
  return `${out}…`;
}

export function drawMonthCard(canvas: HTMLCanvasElement, o: Overview, t: T, lang: string) {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d")!;
  const m = o.monthTotals;
  const money = (p: number) => formatINR(p, { decimals: false });

  // background
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#065f46");
  bg.addColorStop(1, "#0f766e");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,0.06)";
  g.beginPath();
  g.arc(W - 120, 160, 260, 0, Math.PI * 2);
  g.fill();

  // title
  g.fillStyle = "rgba(255,255,255,0.75)";
  g.font = `600 34px ${FONT}`;
  g.fillText(t("ph.card.kicker"), 80, 120);
  g.fillStyle = "#fff";
  g.font = `800 72px ${FONT}`;
  g.fillText(fit(g, monthName(lang as "en", o.month), W - 160), 80, 205);

  // three numbers
  const saved = m.incomePaise - m.expensePaise;
  const boxes: [string, string, string][] = [
    [t("ph.card.in"), money(m.incomePaise), "#d1fae5"],
    [t("ph.card.spent"), money(m.expensePaise), "#fee2e2"],
    [saved >= 0 ? t("ph.card.saved") : t("ph.card.overspent"), money(Math.abs(saved)), saved >= 0 ? "#fef3c7" : "#fecaca"],
  ];
  const bw = (W - 160 - 40) / 3;
  boxes.forEach(([label, value, color], i) => {
    const x = 80 + i * (bw + 20);
    g.fillStyle = "rgba(255,255,255,0.12)";
    roundRect(g, x, 260, bw, 190, 28);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.8)";
    g.font = `600 30px ${FONT}`;
    g.fillText(fit(g, label, bw - 48), x + 24, 315);
    g.fillStyle = color;
    g.font = `800 50px ${FONT}`;
    g.fillText(fit(g, value, bw - 48), x + 24, 395);
  });

  // savings rate and the month before
  g.fillStyle = "#fff";
  g.font = `600 34px ${FONT}`;
  let y = 525;
  if (m.incomePaise > 0) {
    const rate = Math.round((saved / m.incomePaise) * 100);
    g.fillText(fit(g, rate >= 0 ? t("ph.card.savedPct", { n: rate }) : t("ph.card.overPct", { n: -rate }), W - 160), 80, y);
    y += 56;
  }
  if (m.previousExpensePaise > 0) {
    const d = Math.round(((m.expensePaise - m.previousExpensePaise) / m.previousExpensePaise) * 100);
    g.fillStyle = "rgba(255,255,255,0.8)";
    g.fillText(fit(g, d === 0 ? t("ph.card.sameAsLast") : d < 0 ? t("ph.card.lessThanLast", { n: -d }) : t("ph.card.moreThanLast", { n: d }), W - 160), 80, y);
    y += 56;
  }

  // where it went
  const top = o.spending.filter((r) => r.totalPaise > 0).slice(0, 5);
  const panelY = Math.max(y + 20, 640);
  g.fillStyle = "#ffffff";
  roundRect(g, 60, panelY, W - 120, H - panelY - 130, 36);
  g.fill();
  g.fillStyle = "#0f172a";
  g.font = `700 38px ${FONT}`;
  g.fillText(t("ph.card.where"), 110, panelY + 75);
  if (!top.length) {
    g.fillStyle = "#64748b";
    g.font = `500 32px ${FONT}`;
    g.fillText(t("ph.card.nothing"), 110, panelY + 150);
  }
  top.forEach((r, i) => {
    const ry = panelY + 132 + i * 86;
    const pct = m.expensePaise ? r.totalPaise / m.expensePaise : 0;
    g.fillStyle = "#0f172a";
    g.font = `600 32px ${FONT}`;
    const name = r.category ? categoryName(t, r.category) : t("ph.card.other");
    g.fillText(fit(g, name, 520), 110, ry);
    g.textAlign = "right";
    g.font = `700 32px ${FONT}`;
    g.fillText(`${money(r.totalPaise)} · ${Math.round(pct * 100)}%`, W - 110, ry);
    g.textAlign = "left";
    g.fillStyle = "#f1f5f9";
    roundRect(g, 110, ry + 18, W - 220, 16, 8);
    g.fill();
    g.fillStyle = BAR[i % BAR.length];
    roundRect(g, 110, ry + 18, Math.max(16, (W - 220) * pct), 16, 8);
    g.fill();
  });

  // footer
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.font = `700 34px ${FONT}`;
  g.fillText("MandalHisab", 80, H - 70);
  g.font = `500 28px ${FONT}`;
  g.textAlign = "right";
  g.fillText(fit(g, t("ph.card.footer"), W - 480), W - 80, H - 70);
  g.textAlign = "left";
}

/** "Share this month" — the month's card as a picture. */
export function MonthCardButton({ o, className, iconOnly = false }: { o: Overview; className?: string; iconOnly?: boolean }) {
  const t = useT();
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={iconOnly ? "ghost" : "outline"}
      size={iconOnly ? "icon" : "sm"}
      className={className}
      aria-label={t("ph.card.share")}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const c = document.createElement("canvas");
          drawMonthCard(c, o, t, lang);
          const blob = await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("empty"))), "image/png"));
          await deliver([new File([blob], `hisab-${o.month}.png`, { type: "image/png" })], t("ph.card.share"));
        } catch {
          toast.error(t("share.failed"));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Share2 />} {!iconOnly && t("ph.card.share")}
    </Button>
  );
}

/* ------------------------------------------------------------------ the evening reminder */

const TIMES = ["19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00", "22:30"];
const timeLabel = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/**
 * Turn the evening push on / off and pick its time (main book only; it reaches the phones with
 * notifications on). `card`: the invite on the home page while it is off.
 */
export function NudgeControl({ time, card = false }: { time: string | null | undefined; card?: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  const save = (nudgeTime: string | null) =>
    start(async () => {
      const res = await localMutate({ path: "/me/personal/settings", method: "PATCH", body: { nudgeTime } });
      if (!res.ok) return void toast.error(res.error);
      toast.success(nudgeTime ? t("ph.nudge.onToast", { time: timeLabel(nudgeTime) }) : t("ph.nudge.offToast"));
    });
  if (card) {
    return (
      <section className="mb-5 flex items-center gap-3 rounded-2xl bg-indigo-500/8 p-4 ring-1 ring-indigo-500/20">
        <BellRing className="size-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("ph.nudge.title")}</p>
          <p className="text-xs text-muted-foreground">{t("ph.nudge.desc", { time: timeLabel("20:30") })}</p>
        </div>
        <Button size="sm" disabled={pending} onClick={() => save("20:30")}>
          {pending ? <Loader2 className="animate-spin" /> : null} {t("ph.nudge.turnOn")}
        </Button>
      </section>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-muted/40 p-3">
      <BellRing className={cn("mt-0.5 size-5 shrink-0", time ? "text-indigo-600 dark:text-indigo-300" : "text-muted-foreground")} />
      <div className="min-w-0 flex-1">
        <label htmlFor="nudge-time" className="block text-sm font-semibold">
          {t("ph.nudge.title")}
        </label>
        <p className="text-xs text-muted-foreground">{t("ph.nudge.descShort")}</p>
      </div>
      <NativeSelect id="nudge-time" className="w-32" value={time ?? ""} disabled={pending} onChange={(e) => save(e.target.value || null)}>
        <option value="">{t("ph.nudge.off")}</option>
        {TIMES.map((x) => (
          <option key={x} value={x}>
            {timeLabel(x)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
