"use client";

import { useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarDays, ChevronRight, House, Handshake, Landmark, UsersRound, Vote, ListOrdered, ScanLine, Sparkles, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/app/bits";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n/core";
import type { Tone } from "@/lib/tones";
import { track } from "@/lib/analytics";

/**
 * "What's new": new features, each shown until it is opened or the card is closed (remembered on
 * this device). To announce one: add it here with its words (dict `fresh`), an end date, and its
 * id where the card is placed. The oldest can go once their date has passed.
 */
const FEATURES = {
  loans: { icon: Landmark, tone: "indigo", until: "2027-07-31", href: () => "/personal/loans" },
  spend: { icon: Wallet, tone: "amber", until: "2027-06-30", href: () => "/personal/spend" },
  family: { icon: House, tone: "rose", until: "2027-05-31", href: () => "/personal/family" },
  week: { icon: CalendarDays, tone: "emerald", until: "2027-04-30", href: () => "/personal/week" },
  guarantor: { icon: Handshake, tone: "orange", until: "2027-04-30", href: (b: string) => `${b}/settings` },
  voting: { icon: Vote, tone: "violet", until: "2027-04-30", href: (b: string) => `${b}/votes` },
  meeting: { icon: UsersRound, tone: "sky", until: "2027-04-30", href: (b: string) => `${b}/meetings` },
  byShot: { icon: ScanLine, tone: "emerald", until: "2027-03-31", href: (b: string) => `${b}/collect/screenshot` },
  routine: { icon: CalendarCheck, tone: "indigo", until: "2027-03-31", href: (b: string) => `${b}/month-close` },
  queue: { icon: ListOrdered, tone: "orange", until: "2027-03-31", href: (b: string) => `${b}/fund-loans` },
  payShot: { icon: ScanLine, tone: "emerald", until: "2027-03-31", href: (b: string) => `${b}/my?pay=1` },
  myQueue: { icon: ListOrdered, tone: "orange", until: "2027-03-31", href: (b: string) => `${b}/my/upad` },
  personalShot: { icon: ScanLine, tone: "sky", until: "2027-03-31", href: () => "/personal/shared" },
} satisfies Record<string, { icon: typeof ScanLine; tone: Tone; until: string; href: (base: string) => string }>;
export type FeatureId = keyof typeof FEATURES;

const SEEN = "mh:seen-features";
const CHANGED = "mh:seen-features";
const readSeen = () => {
  try {
    return window.localStorage.getItem(SEEN) ?? "";
  } catch {
    // can't remember it was closed: better never shown than shown every time
    return "*";
  }
};
function markSeen(ids: FeatureId[]) {
  try {
    window.localStorage.setItem(SEEN, [...new Set([...readSeen().split(",").filter(Boolean), ...ids])].join(","));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(CHANGED));
}
const subscribe = (fn: () => void) => {
  window.addEventListener(CHANGED, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(CHANGED, fn);
    window.removeEventListener("storage", fn);
  };
};

export function WhatsNew({ ids, base = "", className }: { ids: FeatureId[]; /** /org/<id> */ base?: string; className?: string }) {
  const t = useT();
  // nothing until the page is on the device: what was seen is only known there
  const seen = useSyncExternalStore(subscribe, readSeen, () => "*");
  const close = useCallback(() => markSeen(ids), [ids]);
  if (seen === "*") return null;
  const old = new Set(seen.split(","));
  const today = new Date().toISOString().slice(0, 10);
  const fresh = ids.filter((id) => !old.has(id) && today <= FEATURES[id].until);
  if (!fresh.length) return null;
  return (
    <section aria-label={t("fresh.title")} className={className}>
      <div className="rounded-2xl bg-card p-1.5 shadow-card ring-2 ring-primary/25">
        <div className="flex items-center gap-2 pl-2">
          <Sparkles className="size-4 text-primary" />
          <h2 className="flex-1 text-sm font-bold text-primary">{t("fresh.title")}</h2>
          <Button type="button" variant="ghost" size="icon" aria-label={t("fresh.close")} onClick={close}>
            <X />
          </Button>
        </div>
        {/* a few at a time; the rest follow once these are opened */}
        {fresh.slice(0, 3).map((id) => {
          const f = FEATURES[id];
          return (
            <Link
              key={id}
              href={f.href(base)}
              onClick={() => {
                track("whats_new_opened", { feature: id });
                markSeen([id]);
              }}
              className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 active:bg-muted"
            >
              <IconChip tone={f.tone} size="sm">
                <f.icon />
              </IconChip>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{t(`fresh.${id}` as Key)}</span>
                <span className="block text-[13px] leading-snug text-muted-foreground">{t(`fresh.${id}Sub` as Key)}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
