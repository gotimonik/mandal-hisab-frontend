import { Capacitor, registerPlugin } from "@capacitor/core";
import { site } from "@/config/site";

/**
 * Asking for a rating in the iOS / Android app, with the phone's own rating card (native plugin
 * "AppReview": AppReviewPlugin.java, WebPrintPlugin.swift). The store decides whether it really
 * shows, how often, and never tells us what the person did. Its rules, kept here:
 * - only after real use, and just after something went well (never on opening, never after an error);
 * - never from a button: "Rate MandalHisab" on the Account page opens the store instead;
 * - no question of our own first ("Do you like the app?").
 * What is counted stays on this phone.
 */

/** Things that went well: the moments to count, and to ask after. Names from lib/analytics. */
const GOOD = new Set([
  "hapta_collected",
  "payment_recorded",
  "payment_verified",
  "upad_payment_received",
  "upad_payment_verified",
  "interest_credited",
  "member_reported_payment",
  "personal_entry_added",
  "share_document",
]);

const DAY = 86_400_000;
/** first used this long ago, on this many different days, with this many things done */
const AFTER_DAYS = 7;
const USED_DAYS = 4;
const GOOD_TIMES = 10;
/** Apple allows three a year; this is at most three */
const AGAIN_DAYS = 125;
/** let the "saved" message and any closing sheet settle first */
const WAIT_MS = 2500;

export interface ReviewState {
  /** when counting began */
  since: number;
  /** different days it was used on (as many as matter), and the last of them */
  days: number;
  lastDay: string;
  good: number;
  askedAt?: number;
  /** the last time something failed */
  failedAt?: number;
}

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** What is known after `event`. Unchanged (the same object) when the event doesn't count. */
export function noted(state: ReviewState | null, event: string, now: number): ReviewState | null {
  if (event === "action_failed") return state && { ...state, failedAt: now };
  if (!GOOD.has(event)) return state;
  const s = state ?? { since: now, days: 0, lastDay: "", good: 0 };
  const day = dayOf(now);
  return { ...s, good: s.good + 1, days: s.lastDay === day ? s.days : s.days + 1, lastDay: day };
}

/** Whether now is the time to ask. */
export function shouldAsk(s: ReviewState | null, now: number): boolean {
  if (!s || s.good < GOOD_TIMES || s.days < USED_DAYS || now - s.since < AFTER_DAYS * DAY) return false;
  if (s.askedAt && now - s.askedAt < AGAIN_DAYS * DAY) return false;
  return !(s.failedAt && now - s.failedAt < DAY);
}

const KEY = "mh:review";
function read(): ReviewState | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as ReviewState | null;
    return s && typeof s.good === "number" && typeof s.since === "number" ? s : null;
  } catch {
    return null;
  }
}
function save(s: ReviewState): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/** Someone in the middle of something isn't interrupted: the next good moment will do. */
const busy = () =>
  document.visibilityState !== "visible" ||
  navigator.onLine === false ||
  !!document.querySelector('[role="dialog"], [role="alertdialog"]') ||
  !!document.activeElement?.matches("input, textarea, select, [contenteditable=true]");

let plugin: { ask(): Promise<void> } | undefined;
let waiting: number | undefined;

/** Called for every event (lib/analytics). Does nothing on the website and in app versions without the plugin. */
export function noteForReview(event: string) {
  if (typeof window === "undefined" || !Capacitor.isNativePlatform()) return;
  const before = read();
  const after = noted(before, event, Date.now());
  if (event === "action_failed") window.clearTimeout(waiting);
  if (!after || after === before) return;
  save(after);
  if (event === "action_failed" || !Capacitor.isPluginAvailable("AppReview") || !shouldAsk(after, Date.now())) return;
  window.clearTimeout(waiting);
  waiting = window.setTimeout(() => {
    const now = Date.now();
    const s = read();
    if (!s || !shouldAsk(s, now) || busy()) return;
    // remembered first: if that isn't possible it isn't asked, or it would be asked every time
    if (!save({ ...s, askedAt: now })) return;
    void (plugin ??= registerPlugin<{ ask(): Promise<void> }>("AppReview")).ask().catch(() => {});
  }, WAIT_MS);
}

/** Where a review is written, for the "Rate MandalHisab" link. */
export const reviewLink = (platform: string): string | null => (platform === "ios" ? site.stores.ios && `${site.stores.ios}?action=write-review` : site.stores.android);
