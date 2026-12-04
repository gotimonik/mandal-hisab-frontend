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

/** "₹ 1,200" / "૧૨૦૦" / "१२००" → paise; null when there is no number */
export function spokenAmount(text: string): number | null {
  const ascii = text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - 0x0ae6));
  const m = /(\d[\d,]*(?:\.\d{1,2})?)/.exec(ascii);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
