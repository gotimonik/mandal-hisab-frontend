/**
 * Upad interest "by days" on the Mandal's cycle — the preview of the first cycle, the same sums
 * as the server (mandal-hisab-backend src/services/upad-cycle.ts).
 *
 * The cycle collected in month M runs from the previous month's hapta due date to the day before
 * M's. An upad given inside a cycle pays for its days on the hapta due date that ends it.
 */

/** The Mandal's hapta due day by month (YYYY-MM), and the day for months without hapta. */
export interface CycleDays {
  days: Record<string, number>;
  defaultDay: number;
}

const DAY = 86_400_000;

/** Date in year/month (0-based, may overflow) with the day clamped to the month's last day. */
function clamped(y: number, m: number, day: number) {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last)));
}

/** "1.25" → 125 / 10000 as a fraction of 1 (exact) */
function rateFraction(rate: string): [bigint, bigint] {
  const [i, f = ""] = rate.trim().split(".");
  return [BigInt(i + f), BigInt(100) * BigInt(10) ** BigInt(f.length)];
}

function roundHalfUp(num: bigint, den: bigint) {
  const q = num / den;
  return Number((num % den) * BigInt(2) >= den ? q + BigInt(1) : q);
}

export interface FirstCycle {
  /** first day charged (the date given) */
  from: string;
  /** last day charged (the day before the meeting) */
  to: string;
  /** the meeting the first interest is due at (YYYY-MM-DD) */
  due: string;
  days: number;
  cycleDays: number;
  /** interest for those days */
  partPaise: number;
  /** a full cycle at the plain monthly rate */
  monthlyPaise: number;
  /** given on the meeting day: the first cycle is a full one */
  full: boolean;
}

/** `date` YYYY-MM-DD, `rate` a valid % per month string. */
export function firstCycle(amountPaise: number, rate: string, date: string, cycle: CycleDays): FirstCycle | null {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d || amountPaise <= 0) return null;
  /** the hapta due date of month index `mi` of year `y` (may overflow) */
  const dueOf = (mi: number) => {
    const key = new Date(Date.UTC(y, mi, 1)).toISOString().slice(0, 7);
    return clamped(y, mi, Math.min(28, Math.max(1, cycle.days[key] ?? cycle.defaultDay)));
  };
  const given = new Date(Date.UTC(y, m - 1, d));
  const dueThisMonth = dueOf(m - 1);
  const start = given >= dueThisMonth ? dueThisMonth : dueOf(m - 2);
  const end = given >= dueThisMonth ? dueOf(m) : dueThisMonth;
  const cycleDays = Math.round((end.getTime() - start.getTime()) / DAY);
  const days = Math.round((end.getTime() - given.getTime()) / DAY);
  const [num, den] = rateFraction(rate);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  return {
    from: iso(given),
    to: iso(new Date(end.getTime() - DAY)),
    due: iso(end),
    days,
    cycleDays,
    partPaise: roundHalfUp(BigInt(amountPaise) * num * BigInt(days), den * BigInt(cycleDays)),
    monthlyPaise: roundHalfUp(BigInt(amountPaise) * num, den),
    full: days === cycleDays,
  };
}
