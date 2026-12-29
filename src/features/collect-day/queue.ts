import { spokenNumber } from "@/lib/spoken-number";

/**
 * Collection day without internet: an entry that can't be sent is kept on this phone and sent
 * when the network is back. Every entry has its own idempotency key, so sending it twice
 * (a retry after a timeout) never records the payment twice.
 */

export interface QueuedEntry {
  key: string;
  memberId: string;
  name: string;
  amountPaise: number;
  method: string;
  body: Record<string, unknown>;
  at: string;
  /** one-tap Paid: not sent before this time (ms), so it can still be undone */
  holdUntil?: number;
  /** the server refused it (e.g. a wrong UTR): kept for the admin to see, not retried */
  error?: string;
  /** refused because it looks already recorded (someone else entered it): the admin decides */
  repeat?: boolean;
}

/** How long a one-tap Paid can be undone before it is sent. */
export const HOLD_MS = 5000;
export const isHeld = (e: Pick<QueuedEntry, "holdUntil">, now = Date.now()) => (e.holdUntil ?? 0) > now;

/** What a payment covers, in paise. */
export interface Parts {
  hapta: number;
  interest: number;
  installment: number;
}
export const NO_PARTS: Parts = { hapta: 0, interest: 0, installment: 0 };
export const addParts = (a: Parts, b: Parts): Parts => ({ hapta: a.hapta + b.hapta, interest: a.interest + b.interest, installment: a.installment + b.installment });
/** What is still due after these payments, part by part (a part paid ahead doesn't lower another). */
export const partsLeft = (due: Parts, paid: Parts): Parts => ({ hapta: Math.max(0, due.hapta - paid.hapta), interest: Math.max(0, due.interest - paid.interest), installment: Math.max(0, due.installment - paid.installment) });
export const partsTotal = (p: Parts) => p.hapta + p.interest + p.installment;
/** The parts of an entry waiting on the phone (interest let off with it is settled too). */
export const entryParts = (e: Pick<QueuedEntry, "body">): Parts => {
  const n = (v: unknown) => Math.round(Number(v ?? 0) * 100) || 0;
  return { hapta: n(e.body.hapta), interest: n(e.body.interest) + n(e.body.interestWaive), installment: n(e.body.installment) };
};

/**
 * Payments just recorded, until the amounts due from the server include them. `due` is what the
 * page showed when they were recorded: once the page shows something else, it already counts them
 * — taking them off again would show too little owed.
 */
export interface JustPaid {
  due: number;
  parts: Parts;
}
export const stillToCount = (p: JustPaid | undefined, dueNow: number): Parts => (p && p.due === dueNow ? p.parts : NO_PARTS);

/**
 * The server couldn't be asked, or couldn't answer properly: the payment may or may not be
 * recorded. Keep the entry with its own key and send it again — never enter it as a new one.
 */
export const isTemporary = (code: string | undefined) => !code || ["UNAVAILABLE", "ERROR", "INTERNAL", "RATE_LIMITED", "UNAUTHORIZED"].includes(code);

const storeKey = (orgId: string) => `mh-collect-queue:${orgId}`;

export function readQueue(orgId: string): QueuedEntry[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(storeKey(orgId)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeQueue(orgId: string, q: QueuedEntry[]) {
  try {
    if (q.length) window.localStorage.setItem(storeKey(orgId), JSON.stringify(q));
    else window.localStorage.removeItem(storeKey(orgId));
  } catch {
    /* storage unavailable: entries stay in memory for this visit */
  }
}

/**
 * Split what the member paid into the three parts the API takes: hapta first, then upad
 * interest, then the upad installment; anything more pays hapta ahead.
 */
export function splitPayment(amountPaise: number, due: Parts): Parts {
  let left = amountPaise;
  const take = (n: number) => {
    const x = Math.max(0, Math.min(left, n));
    left -= x;
    return x;
  };
  const hapta = take(due.hapta);
  const interest = take(due.interest);
  const installment = take(due.installment);
  return { hapta: hapta + left, interest, installment };
}

/** "₹ 1,200" / "૧૨૦૦" / "पाँच सौ" / "દોઢ હજાર" → paise; null when no amount was said */
export function spokenAmount(text: string): number | null {
  const n = spokenNumber(text);
  return n ? Math.round(n.rupees * 100) : null;
}
