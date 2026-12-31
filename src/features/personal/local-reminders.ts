"use client";

/**
 * Personal Hisab reminders scheduled on the phone itself (the iOS / Android app only), so they ring
 * with no internet — and for people using it without an account, who get no pushes at all:
 * - each active reminder, at its time (minus "remind before"), India time like the server
 * - the evening reminder for the next 7 days (today's only if nothing was noted today, or udhar is due)
 * - the week's spending on Sunday evening, once something was spent this week
 * Worked out from this device's copy of the book, again after every change. A phone that schedules
 * them tells the server (push device "localReminders"), which then doesn't push the same ones.
 */
import { Capacitor } from "@capacitor/core";
import { formatDate, formatINR } from "@/lib/format";
import { dueAt, nextDue } from "./offline/local";
import { loanStatus } from "./offline/loans";
import { spendPlan } from "./offline/spend-plan";
import { mondayOf, shiftDay, udharBalance, weekSpending, type BookData, type RawEntry } from "./offline/model";

const TAG = "mh-ph";
const NUDGE_DAYS = 7;
/** the same time as the server (personal-weekly.service) */
const WEEKLY_TIME = "19:00";
/** iOS keeps 64 at most; leave room for others */
const MAX = 48;
const DAY = 86_400_000;

export interface LocalWords {
  payTitle: (title: string) => string;
  collectTitle: (title: string) => string;
  due: (amount: string | null, when: string) => string;
  nudgeTitle: string;
  nudgeBody: string;
  udharBody: string;
  weekTitle: (spent: string) => string;
  /** the day before a loan's EMI */
  emiTitle: (amount: string) => string;
  emiBody: (name: string) => string;
  /** a payment the money won't reach (offline/spend-plan) */
  shortTitle: (amount: string, title: string) => string;
  shortBody: (date: string) => string;
  /** `diff` in rupees less (negative) or more than last week; null when there is nothing to compare with */
  weekBody: (amount: string, diff: number | null) => string;
}

interface Planned {
  id: number;
  at: number;
  title: string;
  body: string;
  link: string;
}

/** a stable number for a notification (the plugin wants ints) */
function idFor(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (Math.abs(h) % 2_000_000_000) + 1;
}
const isoDay = (ms: number) => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);

/** What should ring, and when — from the device's copy of the book (pure: tested on its own). */
export function planLocalReminders(book: BookData | null, entries: RawEntry[], words: LocalWords, now = Date.now()): Planned[] {
  if (!book) return [];
  const out: Planned[] = [];
  for (const r of book.reminderDocs ?? []) {
    if (!r.isActive) continue;
    let d = r.dueDate;
    const at = (day: string) => dueAt(day, r.time) - r.remindBeforeMinutes * 60_000;
    // already rung for this date and not marked paid: the next one (repeating reminders)
    if (r.notifiedFor === d) {
      if (r.repeat === "once") continue;
      d = nextDue(d, r.repeat, r.anchorDay);
    }
    for (let guard = 0; guard < 500 && at(d) <= now && r.repeat !== "once"; guard++) d = nextDue(d, r.repeat, r.anchorDay);
    if (at(d) <= now) continue;
    const when = `${formatDate(d)} ${r.time}`;
    out.push({
      id: idFor(`${r._id}:${d}`),
      at: at(d),
      title: r.kind === "receive" ? words.collectTitle(r.person || r.title) : words.payTitle(r.title),
      body: words.due(r.amountPaise ? formatINR(r.amountPaise, { decimals: false }) : null, when),
      link: "/personal/reminders",
    });
  }
  const time = book.settings?.nudgeTime;
  if (time && book.isMain !== false) {
    const today = isoDay(now);
    const noted = entries.some((e) => isoDay(new Date(e.createdAt).getTime()) === today || e.date === today);
    const udharDue = (book.udhar ?? []).some((u) => !u.isArchived && u.remindOn && u.remindOn <= today && udharBalance(u) !== 0);
    for (let i = 0; i < NUDGE_DAYS; i++) {
      const day = isoDay(now + i * DAY);
      const at = dueAt(day, time);
      if (at <= now) continue;
      if (i === 0 && noted && !udharDue) continue;
      const udhar = i === 0 && udharDue;
      out.push({ id: idFor(`nudge:${day}`), at, title: words.nudgeTitle, body: udhar ? words.udharBody : words.nudgeBody, link: udhar ? "/personal/udhar" : "/personal" });
    }
  }
  if (book.settings?.weekly && book.isMain !== false) {
    const monday = mondayOf(isoDay(now));
    const sunday = shiftDay(monday, 6);
    const at = dueAt(sunday, WEEKLY_TIME);
    // worked out as if the week were over: every new entry works it out again
    const w = weekSpending(entries, monday, sunday);
    if (at > now && w.spentPaise > 0) {
      const diff = w.beforePaise ? w.spentPaise - w.beforePaise : null;
      const money = (p: number) => formatINR(p, { decimals: false });
      out.push({ id: idFor(`week:${monday}`), at, title: words.weekTitle(money(w.spentPaise)), body: words.weekBody(money(Math.abs(diff ?? 0)), diff), link: `/personal/week?w=${monday}` });
    }
  }
  const ids = new Set(entries.map((e) => e._id));
  for (const l of book.loans ?? []) {
    const next = loanStatus(l, ids, isoDay(now)).next;
    const at = next ? dueAt(shiftDay(next.date, -1), "10:00") : 0;
    // not when they already have a reminder for it
    if (!next || at <= now || (book.reminderDocs ?? []).some((r) => r.isActive && r.kind !== "receive" && r.amountPaise === l.emiPaise && r.dueDate === next.date)) continue;
    out.push({ id: idFor(`emi:${l._id}:${next.date}`), at, title: words.emiTitle(formatINR(next.paise, { decimals: false })), body: words.emiBody(l.name), link: "/personal/loans" });
  }
  // "₹2,300 short for Rent": three days before, at 10 in the morning (or the next morning when it is nearer)
  const short = spendPlan(book, entries, isoDay(now))?.short;
  if (short) {
    let day = shiftDay(short.date, -3);
    if (dueAt(day, "10:00") <= now) day = shiftDay(isoDay(now), 1);
    if (day <= short.date) out.push({ id: idFor(`short:${short.title}:${short.date}`), at: dueAt(day, "10:00"), title: words.shortTitle(formatINR(short.paise, { decimals: false }), short.title), body: words.shortBody(formatDate(short.date)), link: "/personal/spend" });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX);
}

/** This app can ring reminders itself (an app build with the plugin). */
export const canRingLocally = () => typeof window !== "undefined" && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");

const ASKED = "mh-local-reminders-asked";
let listening = false;

/** Put the planned reminders on the phone, replacing the ones scheduled before. */
export async function scheduleLocalReminders(book: BookData | null, entries: RawEntry[], words: LocalWords) {
  if (!canRingLocally()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const planned = planLocalReminders(book, entries, words);
  if (!listening) {
    listening = true;
    // a tapped reminder opens its page
    void LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
      const link = (a.notification.extra as { link?: string } | undefined)?.link;
      if (link && link.startsWith("/")) window.location.assign(link);
    });
  }
  let perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted" && planned.length) {
    // ask once; after that it's the phone's settings
    let asked = false;
    try {
      asked = localStorage.getItem(ASKED) === "1";
      localStorage.setItem(ASKED, "1");
    } catch {
      /* nothing to remember it in */
    }
    if (!asked) perm = await LocalNotifications.requestPermissions();
  }
  await cancelLocalReminders();
  if (perm.display !== "granted" || !planned.length) return;
  await LocalNotifications.schedule({
    notifications: planned.map((p) => ({ id: p.id, title: p.title, body: p.body, schedule: { at: new Date(p.at), allowWhileIdle: true }, extra: { tag: TAG, link: p.link } })),
  });
}

/** Signed out (or nothing to ring): take this app's Personal Hisab reminders off the phone. */
export async function cancelLocalReminders() {
  if (!canRingLocally()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const { notifications } = await LocalNotifications.getPending();
  const mine = notifications.filter((n) => (n.extra as { tag?: string } | undefined)?.tag === TAG);
  if (mine.length) await LocalNotifications.cancel({ notifications: mine.map((n) => ({ id: n.id })) });
}
