/**
 * Loans on this phone: what is left, when it ends, and what paying extra saves. Worked out from what
 * was left on a day (`asOf`), the interest and the EMI, taking every EMI as paid on its day — banks
 * collect it themselves — and interest a month at a time. The bank's own figure can differ a little
 * (it counts days); correcting "left to pay" starts again from the new figure.
 */
import { daysInMonth } from "./household";
import { shiftMonth } from "./model";

export const LOAN_KINDS = ["home", "vehicle", "gold", "personal", "education", "business", "other"] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];

/** As stored (mandal-hisab-backend personal-loans.service `loanRaw`). */
export interface RawLoan {
  _id: string;
  name: string;
  kind: LoanKind;
  leftPaise: number;
  asOf: string;
  /** % a year */
  rate: number;
  /** null: only the interest each month, the loan itself at the end */
  emiPaise: number | null;
  dueDay: number;
  categoryId: string | null;
  walletId: string | null;
  /** EMIs noted as spending, by month */
  paid: Record<string, { entryId: string; amountPaise: number; date: string }>;
  extras: { _id: string; amountPaise: number; date: string; entryId: string | null }[];
}

/** 50 years: further than any EMI that covers its interest needs to be shown */
const MAX_MONTHS = 600;
const dueIn = (month: string, day: number) => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
const interestOn = (left: number, rate: number) => Math.round((left * rate) / 1200);

/** One EMI: when only a few rupees would be left after it, the bank takes them with the last one. */
const emiOn = (left: number, interest: number, emi: number) => (left + interest <= emi * 1.05 ? left + interest : emi);

/** The first EMI day after a day. */
export function firstDue(after: string, day: number) {
  const here = dueIn(after.slice(0, 7), day);
  return here > after ? here : dueIn(shiftMonth(after.slice(0, 7), 1), day);
}

/** Month by month from an amount until nothing is left (or, with no EMI, for one month). */
function payOff(left: number, rate: number, emi: number, once = 0) {
  let months = 0;
  let interest = 0;
  left -= once;
  while (left > 0 && months < MAX_MONTHS) {
    const i = interestOn(left, rate);
    if (emi <= i) return null; // never ends
    interest += i;
    left = left + i - emiOn(left, i, emi);
    months++;
  }
  return left > 0 ? null : { months, interest };
}

export interface LoanStatus {
  leftPaise: number;
  done: boolean;
  /** the next payment, today's included */
  next: { date: string; paise: number } | null;
  /** when the last EMI falls (null: interest only, or it never ends) */
  ends: string | null;
  emisLeft: number | null;
  /** interest still to pay */
  interestPaise: number | null;
  /** this month's payment day has come and it isn't noted as spending */
  toNote: { month: string; date: string; paise: number } | null;
}

export function loanStatus(l: RawLoan, entryIds: ReadonlySet<string>, today: string): LoanStatus {
  // an extra payment whose entry was deleted didn't happen
  const extras = l.extras.filter((x) => (!x.entryId || entryIds.has(x.entryId)) && x.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const noted = (month: string) => !!l.paid[month] && entryIds.has(l.paid[month].entryId);
  let left = l.leftPaise;
  let x = 0;
  const takeExtras = (until: string) => {
    for (; x < extras.length && extras[x].date <= until; x++) left = Math.max(0, left - extras[x].amountPaise);
  };
  const pay = () => {
    const i = interestOn(left, l.rate);
    return l.emiPaise === null ? i : emiOn(left, i, l.emiPaise);
  };
  let due = firstDue(l.asOf, l.dueDay);
  let toNote: LoanStatus["toNote"] = null;
  for (let n = 0; n < MAX_MONTHS && due < today && left > 0; n++) {
    takeExtras(due);
    if (left <= 0) break;
    const paise = pay();
    const month = due.slice(0, 7);
    if (month === today.slice(0, 7) && !noted(month) && paise > 0) toNote = { month, date: due, paise };
    if (l.emiPaise !== null) left = left + interestOn(left, l.rate) - paise;
    due = dueIn(shiftMonth(month, 1), l.dueDay);
  }
  takeExtras(today);
  let next: LoanStatus["next"] = null;
  if (left > 0) {
    // due today and noted already: the one after it
    if (due === today && noted(due.slice(0, 7))) {
      const paise = pay();
      if (l.emiPaise !== null) left = left + interestOn(left, l.rate) - paise;
      due = dueIn(shiftMonth(due.slice(0, 7), 1), l.dueDay);
    } else if (due === today) toNote = { month: due.slice(0, 7), date: due, paise: pay() };
    if (left > 0) next = { date: due, paise: pay() };
  }
  const rest = l.emiPaise === null ? null : payOff(left, l.rate, l.emiPaise);
  return {
    leftPaise: left,
    done: left <= 0,
    next,
    ends: rest && rest.months > 0 ? dueIn(shiftMonth(due.slice(0, 7), rest.months - 1), l.dueDay) : null,
    emisLeft: rest ? rest.months : null,
    interestPaise: rest ? rest.interest : null,
    toNote,
  };
}

/** Paying more: how many months sooner it ends and how much interest that saves. */
export function whatIf(l: Pick<RawLoan, "rate" | "emiPaise">, leftPaise: number, extra: { monthly?: number; once?: number }) {
  if (l.emiPaise === null) return null;
  const now = payOff(leftPaise, l.rate, l.emiPaise);
  const then = payOff(leftPaise, l.rate, l.emiPaise + (extra.monthly ?? 0), Math.min(leftPaise, extra.once ?? 0));
  if (!now || !then) return null;
  return { monthsSooner: now.months - then.months, savedPaise: now.interest - then.interest };
}

/** The yearly rate that makes `emis` EMIs pay off a loan ("I don't know the interest"); null when they can't. */
export function rateFor(leftPaise: number, emiPaise: number, emis: number): number | null {
  if (leftPaise <= 0 || emiPaise <= 0 || emis < 1 || emiPaise * emis < leftPaise) return null;
  const worth = (rate: number) => {
    const r = rate / 1200;
    return r === 0 ? emiPaise * emis : (emiPaise * (1 - (1 + r) ** -emis)) / r;
  };
  let lo = 0;
  let hi = 100;
  if (worth(hi) > leftPaise) return null;
  for (let n = 0; n < 60; n++) {
    const mid = (lo + hi) / 2;
    if (worth(mid) > leftPaise) lo = mid;
    else hi = mid;
  }
  return Math.round(lo * 1000) / 1000;
}

/** An EMI has to be more than the first month's interest. */
export const emiCovers = (leftPaise: number, rate: number, emiPaise: number | null) => emiPaise === null || emiPaise > interestOn(leftPaise, rate);

/** Payments of all loans from today until (not on) a day, and this month's not noted yet. */
export function loanPayments(loans: RawLoan[] | undefined, entryIds: ReadonlySet<string>, today: string, until: string) {
  const out: { loan: RawLoan; date: string; paise: number }[] = [];
  for (const loan of loans ?? []) {
    const st = loanStatus(loan, entryIds, today);
    if (st.toNote && st.toNote.date < today) out.push({ loan, date: today, paise: st.toNote.paise });
    // (one further on is close enough to the same amount)
    for (let d = st.next?.date, n = 0; d && d < until && n < (st.emisLeft ?? 99); n++, d = dueIn(shiftMonth(d.slice(0, 7), 1), loan.dueDay)) out.push({ loan, date: d, paise: st.next!.paise });
  }
  return out;
}
