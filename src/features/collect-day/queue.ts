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
  /** the server refused it (e.g. a wrong UTR): kept for the admin to see, not retried */
  error?: string;
}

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
export function splitPayment(amountPaise: number, due: { hapta: number; interest: number; installment: number }) {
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
