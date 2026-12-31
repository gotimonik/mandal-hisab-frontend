/**
 * "You can spend today": the money there is, less everything that has to be paid before the next
 * salary, shared over the days until then. Worked out on the phone from what is already noted —
 * bills (reminders), the person's Mandals, household hisab, udhar to give back, savings goals — so
 * the only thing to set is the day the salary comes. A guide, never a promise: it is as right as
 * the wallets' balances, which is why the page also asks "is your cash still ₹…?".
 */
import type { PWalletWithBalance } from "../types";
import { goalStatus } from "../goal-status";
import { daysInMonth, monthBill } from "./household";
import { loanPayments } from "./loans";
import { nextDue } from "./local";
import { shiftDay, shiftMonth, udharBalance, walletBalances, type BookData, type RawEntry } from "./model";

export interface Kept {
  kind: "bill" | "hapta" | "upad" | "household" | "udhar" | "loan";
  /** the bill, Mandal, household item or person */
  title: string;
  /** when it is due; today when it is late */
  date: string;
  late: boolean;
  paise: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dayIn = (month: string, day: number) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`;
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** The next time the salary comes, after today. 0 (no fixed day) = the 1st of next month. */
export function nextSalary(today: string, day: number): string {
  const month = today.slice(0, 7);
  if (day > 0 && dayIn(month, day) > today) return dayIn(month, day);
  return dayIn(shiftMonth(month, 1), day || 1);
}
/** The last time it should have come, today included. */
export function lastSalary(today: string, day: number): string {
  const here = dayIn(today.slice(0, 7), day);
  return here <= today ? here : dayIn(shiftMonth(today.slice(0, 7), -1), day);
}

/** Everything to be paid from today until (not on) a day, in order of its date. */
export function toPay(b: BookData, entries: RawEntry[], today: string, until: string): { kept: Kept[]; unknown: string[] } {
  const kept: Kept[] = [];
  const unknown: string[] = [];
  const put = (kind: Kept["kind"], title: string, due: string, paise: number) => {
    if (paise > 0 && due < until) kept.push({ kind, title, date: due < today ? today : due, late: due < today, paise });
  };

  // the person's Mandals: what is due now, and the next hapta and upad payment
  for (const m of (b.isMain && b.mandals?.items) || []) {
    if (m.currency !== "INR") continue;
    put("hapta", m.name, today, m.haptaDuePaise);
    put("upad", m.name, today, m.upadInterestDuePaise + m.upadInstallmentDuePaise);
    if (m.nextHapta && m.nextHapta.dueDate > today) put("hapta", m.name, m.nextHapta.dueDate, m.nextHapta.amountPaise);
    if (m.nextUpad && m.nextUpad.dueDate > today) put("upad", m.name, m.nextUpad.dueDate, m.nextUpad.amountPaise);
  }
  const mandalPaise = new Set(kept.map((k) => k.paise));
  const savings = new Set(b.categories.filter((k) => k.key === "savings").map((k) => k._id));

  // loans: an EMI whose day has passed but isn't noted is still in the wallets' balance
  const ids = new Set(entries.map((e) => e._id));
  for (const p of loanPayments(b.loans, ids, today, until)) put("loan", p.loan.name, p.date, p.paise);
  const loanCats = new Set(b.categories.filter((k) => k.key === "loan").map((k) => k._id));
  const emis = new Set((b.loans ?? []).map((l) => l.emiPaise));

  for (const r of b.reminderDocs ?? []) {
    if (!r.isActive || r.kind === "receive") continue;
    // a reminder for the same hapta: the Mandal's own figure is already in
    if (r.categoryId && savings.has(r.categoryId) && r.amountPaise && mandalPaise.has(r.amountPaise)) continue;
    // or for the same EMI
    if (r.categoryId && loanCats.has(r.categoryId) && r.amountPaise && emis.has(r.amountPaise)) continue;
    let d = r.dueDate;
    if (r.repeat !== "once") {
      // one that was never marked paid counts once, not for every month missed
      for (let guard = 0; guard < 600; guard++) {
        const n = nextDue(d, r.repeat, r.anchorDay);
        if (n > today) break;
        d = n;
      }
    }
    for (let guard = 0; guard < 60 && d < until; guard++) {
      if (r.amountPaise) put("bill", r.title, d, r.amountPaise);
      else if (!unknown.includes(r.title)) unknown.push(r.title);
      if (r.repeat === "once") break;
      d = nextDue(d, r.repeat, r.anchorDay);
    }
  }

  // milk, maid …: last month's bill if it isn't paid, and this month's when it falls before the salary
  const month = today.slice(0, 7);
  for (const h of b.household ?? []) {
    if (h.isArchived) continue;
    for (const m of [shiftMonth(month, -1), month]) {
      if (h.startDate.slice(0, 7) > m || (h.paid[m] && ids.has(h.paid[m].entryId))) continue;
      put("household", h.name, `${shiftMonth(m, 1)}-01`, monthBill(h, m).amountPaise);
    }
  }

  for (const u of b.udhar ?? []) if (!u.isArchived && u.remindOn) put("udhar", u.name, u.remindOn, -udharBalance(u));

  return { kept: kept.sort((a, c) => a.date.localeCompare(c.date) || Number(c.late) - Number(a.late)), unknown };
}

export interface SpendPlan {
  until: string;
  /** days to share it over, today included */
  days: number;
  /** in the wallets now (goals' own wallets not counted) */
  havePaise: number;
  kept: Kept[];
  keptPaise: number;
  /** reminders with no amount: not counted */
  unknown: string[];
  goals: { name: string; paise: number }[];
  goalsPaise: number;
  /** what is left for everything else until the salary (never below 0) */
  freePaise: number;
  /** today's share, as it was this morning */
  allowancePaise: number;
  /** today's spending that counts against it (bills that were kept aside don't) */
  spentPaise: number;
  /** below 0: gone over today */
  leftPaise: number;
  /** each day from tomorrow, if nothing more is spent today beyond its share */
  tomorrowPaise: number;
  /** the first payment the money doesn't reach */
  short: { title: string; date: string; paise: number } | null;
  /** the salary day has just passed and no money in is noted */
  salaryMissing: boolean;
}

/** ₹437 → ₹430: a round figure is easier to keep in mind, and errs on the safe side */
const tidy = (p: number) => {
  const step = p >= 100_00 ? 1000 : 100;
  return Math.max(0, Math.floor(p / step) * step);
};

/** null: not set up, or a family book (its wallets aren't anyone's money). */
export function spendPlan(b: BookData, entries: RawEntry[], today: string): SpendPlan | null {
  const day = b.settings.salaryDay;
  if (day === null || day === undefined || b.family) return null;
  const until = nextSalary(today, day);
  const days = Math.max(1, daysFrom(today, until));
  const wallets = walletBalances(b, entries).filter((w) => !w.isArchived);
  const havePaise = wallets.filter((w) => !w.goal).reduce((a, w) => a + w.balancePaise, 0);
  const { kept, unknown } = toPay(b, entries, today, until);
  const keptPaise = kept.reduce((a, k) => a + k.paise, 0);

  // savings goals: this month's share, less what was already moved this month. They give way to bills.
  const month = today.slice(0, 7);
  let room = Math.max(0, havePaise - keptPaise);
  const goals: { name: string; paise: number }[] = [];
  for (const w of wallets.filter((x): x is PWalletWithBalance => !!x.goal)) {
    const moved = entries.reduce((a, e) => (e.type === "transfer" && e.date.startsWith(month) ? a + (e.toWalletId === w._id ? e.amountPaise : e.walletId === w._id ? -e.amountPaise : 0) : a), 0);
    const start = goalStatus({ ...w, balancePaise: w.balancePaise - Math.max(0, moved) }, today);
    const paise = Math.min(room, Math.max(0, (start.perMonth ?? 0) - Math.max(0, moved)));
    if (paise > 0) goals.push({ name: w.name, paise });
    room -= paise;
  }
  const goalsPaise = goals.reduce((a, g) => a + g.paise, 0);

  // a bill paid today came out of what was kept aside, not out of today's share
  const titles = new Set((b.reminderDocs ?? []).filter((r) => r.lastPaidDate === today).map((r) => r.title));
  const household = new Set((b.household ?? []).flatMap((h) => Object.values(h.paid).map((p) => p.entryId)));
  const loans = new Set((b.loans ?? []).flatMap((l) => [...Object.values(l.paid), ...l.extras].map((p) => p.entryId)));
  const spentPaise = entries.reduce((a, e) => (e.type === "expense" && e.date === today && !e.source && !household.has(e._id) && !loans.has(e._id) && !(e.note && titles.has(e.note)) ? a + e.amountPaise : a), 0);

  const net = havePaise - keptPaise - goalsPaise;
  const allowancePaise = tidy((net + spentPaise) / days);
  const leftPaise = allowancePaise - spentPaise;
  const tomorrowPaise = days > 1 ? tidy((net - Math.max(0, leftPaise)) / (days - 1)) : 0;

  let short: SpendPlan["short"] = null;
  let left = havePaise;
  for (const k of kept) {
    left -= k.paise;
    if (left < 0) {
      short = { title: k.title, date: k.date, paise: -left };
      break;
    }
  }
  const came = day > 0 ? lastSalary(today, day) : null;
  const salaryMissing = !!came && daysFrom(came, today) <= 10 && !entries.some((e) => e.type === "income" && e.date >= shiftDay(came, -5));
  return { until, days, havePaise, kept, keptPaise, unknown, goals, goalsPaise, freePaise: Math.max(0, net), allowancePaise, spentPaise, leftPaise, tomorrowPaise, short, salaryMissing };
}

/** What a wallet's opening balance has to be for it to hold `actual` now. */
export const openingFor = (w: Pick<PWalletWithBalance, "openingBalancePaise" | "balancePaise">, actualPaise: number) => w.openingBalancePaise + actualPaise - w.balancePaise;
