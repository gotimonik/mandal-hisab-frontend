/**
 * Personal Hisab on this device: the shapes kept offline, and the sums the server does for the
 * home page and the passbook, done here from the device's copy so they work with no internet.
 * Keep these in step with mandal-hisab-backend/src/services/personal.service.ts (overview,
 * passbook, walletBalances); tests/unit/personal-offline-model.test.ts checks the rules.
 */
import type { CategoryTotal, EntryType, MandalSync, Overview, PBill, PCategory, PEntry, PWallet, PWalletWithBalance, ReminderList } from "../types";
import type { HouseholdCalc, HouseholdKind, HouseholdUnit } from "./household";
import type { BookList, RawReminder } from "./local";
import type { RawLoan } from "./loans";
import type { Family } from "../family-rules";

/** An entry as the sync endpoint sends it: ids, not nested wallets / categories. */
export interface RawEntry {
  _id: string;
  type: EntryType;
  amountPaise: number;
  date: string;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note: string | null;
  bill: PBill | null;
  source: { organizationId: string; kind: string; part: "main" | "spend" } | null;
  /** made by an udhar entry that named a wallet (money in / out, not income or spending) */
  udhar?: { personId: string; lineId: string } | null;
  /** who added it, in a family book (null: the book's owner) */
  by?: string | null;
  createdAt: string;
}

export type SyncWallet = PWalletWithBalance & { isDefault?: boolean };

/** The person's own hisab in each Mandal they are a member of (main book only, asked for with mandals=1). */
export interface MandalSnapshot {
  /** server time it was worked out */
  at: string;
  items: {
    organizationId: string;
    name: string;
    currency: string;
    savingsPaise: number;
    upadPaise: number;
    haptaDuePaise: number;
    haptaDueMonths: number;
    upadInterestDuePaise: number;
    upadInstallmentDuePaise: number;
    payNowPaise: number;
    nextHapta: { dueDate: string; amountPaise: number } | null;
    /** next month's upad interest and installment (absent from an older copy) */
    nextUpad?: { dueDate: string; amountPaise: number } | null;
  }[];
}

/** A household item (milk, maid …) as stored — the calendar and bills are worked out from it (./household). */
export interface RawHousehold extends HouseholdCalc {
  _id: string;
  name: string;
  kind: HouseholdKind;
  unit: HouseholdUnit;
  /** months paid: "YYYY-MM" → the spending entry made for it */
  paid: Record<string, { entryId: string; amountPaise: number; date: string }>;
  categoryId: string | null;
  walletId: string | null;
  isArchived: boolean;
}

/** Udhar: one person's khata page (money given / got, outside the wallets). */
export interface RawUdhar {
  _id: string;
  name: string;
  phone: string | null;
  /** walletId: the wallet the money left or came into (its entry is entryId); null = kept outside the wallets */
  lines: { _id: string; type: "gave" | "got"; amountPaise: number; date: string; note: string | null; walletId?: string | null; entryId?: string | null; createdAt: string }[];
  remindOn: string | null;
  isArchived: boolean;
  updatedAt: string;
}

/** What is left with a person: more than 0 = they will give you; less than 0 = you will give them. */
export const udharBalance = (u: Pick<RawUdhar, "lines">) => u.lines.reduce((a, l) => a + (l.type === "gave" ? l.amountPaise : -l.amountPaise), 0);

/** All udhar together: to get, to give. */
export function udharTotals(list: RawUdhar[] | undefined) {
  let getPaise = 0;
  let givePaise = 0;
  for (const u of list ?? []) {
    const b = udharBalance(u);
    if (b > 0) getPaise += b;
    else givePaise -= b;
  }
  return { getPaise, givePaise, netPaise: getPaise - givePaise };
}

/** An occasion's budget (Diwali, a wedding, a trip): the plan only; spending is added up from the entries. */
export interface RawOccasion {
  _id: string;
  name: string;
  kind: "diwali" | "navratri" | "uttarayan" | "wedding" | "trip" | "school" | "other";
  from: string;
  to: string;
  budgetPaise: number;
  /** empty = all spending */
  categoryIds: string[];
  /** last time, to compare with (null = a year before) */
  compareFrom: string | null;
  compareTo: string | null;
}

const shiftYear = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`.replace(/-02-29$/, "-02-28");
/** "2026-12-30", −1 → "2026-12-29" */
export const shiftDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Spending in an occasion's days, against the budget and against last time (in full, and by the same day). */
export function occasionStatus(o: RawOccasion, entries: RawEntry[], today: string) {
  const cats = new Set(o.categoryIds);
  const spentIn = (from: string, to: string) => entries.filter((e) => e.type === "expense" && e.date >= from && e.date <= to && (!cats.size || (e.categoryId && cats.has(e.categoryId)))).reduce((a, e) => a + e.amountPaise, 0);
  const cf = o.compareFrom ?? shiftYear(o.from, -1);
  const ct = o.compareTo ?? shiftYear(o.to, -1);
  const spentPaise = spentIn(o.from, o.to);
  const state: "upcoming" | "on" | "done" = today < o.from ? "upcoming" : today > o.to ? "done" : "on";
  // by the same day last time: as many days into it as we are now
  const into = state === "on" ? daysBetween(o.from, today) : null;
  const lastPaise = spentIn(cf, ct);
  const lastByNowPaise = into === null ? null : spentIn(cf, shiftDay(cf, into));
  return { state, spentPaise, leftPaise: o.budgetPaise - spentPaise, lastPaise, lastByNowPaise, compareFrom: cf, compareTo: ct, daysToGo: state === "upcoming" ? daysBetween(today, o.from) : null };
}

/** GET /me/personal/sync */
export interface SyncPayload {
  serverTime: string;
  full: boolean;
  user: string;
  book: { id: string; name: string; isMain: boolean; family?: Family | null };
  person: string;
  wallets: SyncWallet[];
  categories: PCategory[];
  settings: { monthlyBudgetPaise: number | null; budgetAlerts: boolean; nudgeTime?: string | null; /** the week's spending on Sunday evening */ weekly?: boolean; /** "you can spend today": 1–31, 0 = no fixed salary day, null = not set up */ salaryDay?: number | null };
  reminders: ReminderList;
  reminderDocs: RawReminder[];
  mandalSync: MandalSync | null;
  mandalNames: Record<string, string>;
  books: BookList;
  entries: RawEntry[];
  entryCount: number;
  entryHash: string;
  ids?: string[];
  mandals?: MandalSnapshot;
  household?: RawHousehold[];
  udhar?: RawUdhar[];
  occasions?: RawOccasion[];
  loans?: RawLoan[];
}

/** Everything about one book except its entries, as last synced. */
export interface BookData {
  user: string;
  bookId: string;
  name: string;
  isMain: boolean;
  /** shared with the family: who is in it */
  family?: Family | null;
  person: string;
  /** server time of the last sync (null: never synced — the next pull is a full one) */
  serverTime: string | null;
  wallets: SyncWallet[];
  categories: PCategory[];
  settings: { monthlyBudgetPaise: number | null; budgetAlerts: boolean; nudgeTime?: string | null; /** the week's spending on Sunday evening */ weekly?: boolean; /** "you can spend today": 1–31, 0 = no fixed salary day, null = not set up */ salaryDay?: number | null };
  /** alerts only (reminders themselves are worked out from reminderDocs) */
  reminders: ReminderList;
  reminderDocs: RawReminder[];
  mandalSync: MandalSync | null;
  mandalNames: Record<string, string>;
  /** last known Mandal hisab (kept for offline; refreshed every ~15 minutes when online) */
  mandals?: MandalSnapshot | null;
  household?: RawHousehold[];
  udhar?: RawUdhar[];
  occasions?: RawOccasion[];
  loans?: RawLoan[];
}

export function bookFromPayload(p: SyncPayload, previous?: BookData | null): BookData {
  return {
    user: p.user,
    bookId: p.book.id,
    name: p.book.name,
    isMain: p.book.isMain,
    family: p.book.family ?? null,
    person: p.person,
    serverTime: p.serverTime,
    wallets: p.wallets,
    categories: p.categories,
    settings: p.settings,
    reminders: p.reminders,
    reminderDocs: p.reminderDocs ?? [],
    mandalSync: p.mandalSync,
    mandalNames: p.mandalNames,
    household: p.household ?? [],
    udhar: p.udhar ?? [],
    occasions: p.occasions ?? [],
    loans: p.loans ?? [],
    mandals: p.mandals ?? (previous && previous.user === p.user && previous.bookId === p.book.id ? (previous.mandals ?? null) : null),
  };
}

/** Wallet total, Mandal savings and what is owed to the Mandals (INR Mandals only): what the person really owns. */
export function netWorth(walletTotalPaise: number, snap: MandalSnapshot | null | undefined, udharNetPaise = 0) {
  const items = (snap?.items ?? []).filter((m) => m.currency === "INR");
  const savingsPaise = items.reduce((a, m) => a + m.savingsPaise, 0);
  const owedPaise = items.reduce((a, m) => a + m.upadPaise + m.payNowPaise, 0);
  return { items, savingsPaise, owedPaise, udharNetPaise, netPaise: walletTotalPaise + savingsPaise - owedPaise + udharNetPaise };
}

/* ------------------------------------------------------------------ ids and money */

let counter = Math.floor(Math.random() * 0xffffff);
const hex = (n: number, len: number) => n.toString(16).padStart(len, "0").slice(-len);
const randomHex = (bytes: number) => {
  const a = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(a);
  else for (let i = 0; i < bytes; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, (b) => hex(b, 2)).join("");
};

/** A MongoDB-style ObjectId made on the device (time + random + counter), so an entry made offline has its final id at once. */
export function newObjectId(): string {
  counter = (counter + 1) % 0xffffff;
  return hex(Math.floor(Date.now() / 1000), 8) + randomHex(5) + hex(counter, 6);
}

/** "350.5" → 35050 (no floating-point surprises) */
export function rupeesToPaise(v: string): number {
  const [r, p = ""] = v.replace(/[,₹\s]/g, "").split(".");
  return Number(r || "0") * 100 + Number((p + "00").slice(0, 2));
}

/* ------------------------------------------------------------------ joining ids to names */

const walletOut = (w: PWallet): PWallet => ({ _id: w._id, name: w.name, key: w.key ?? null, kind: w.kind, upiApp: w.kind === "upi" ? (w.upiApp ?? null) : null, isArchived: w.isArchived, goal: w.goal ?? null });
const categoryOut = (k: PCategory): PCategory => ({ _id: k._id, kind: k.kind, name: k.name, key: k.key ?? null, tone: k.tone, icon: k.icon ?? null, monthlyBudgetPaise: k.monthlyBudgetPaise ?? null, isArchived: k.isArchived });

export interface Lookup {
  wallet: Map<string, SyncWallet>;
  category: Map<string, PCategory>;
  mandalNames: Record<string, string>;
}
export const lookup = (b: BookData): Lookup => ({ wallet: new Map(b.wallets.map((w) => [w._id, w])), category: new Map(b.categories.map((k) => [k._id, k])), mandalNames: b.mandalNames });

/** The same shape as the API's entries, so every list and form works on either. */
export function toPEntry(e: RawEntry, l: Lookup): PEntry {
  const w = l.wallet.get(e.walletId);
  const tw = e.toWalletId ? l.wallet.get(e.toWalletId) : undefined;
  const k = e.categoryId ? l.category.get(e.categoryId) : undefined;
  return {
    _id: e._id,
    type: e.type,
    amountPaise: e.amountPaise,
    date: e.date,
    note: e.note,
    wallet: w ? walletOut(w) : null,
    toWallet: tw ? walletOut(tw) : null,
    category: k ? categoryOut(k) : null,
    mandal: e.source ? { organizationId: e.source.organizationId, name: l.mandalNames[e.source.organizationId] ?? null, kind: e.source.kind, part: e.source.part } : null,
    udhar: e.udhar ?? null,
    by: e.by ?? null,
    bill: e.bill,
  };
}

/** Newest first: date, then id (ids grow with time). */
export const byNewest = (a: RawEntry, b: RawEntry) => (a.date === b.date ? (a._id < b._id ? 1 : a._id > b._id ? -1 : 0) : a.date < b.date ? 1 : -1);
/** Oldest first, as a passbook reads: date, then when it was made, then id. */
const byOldest = (a: RawEntry, b: RawEntry) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.createdAt !== b.createdAt ? (a.createdAt < b.createdAt ? -1 : 1) : a._id < b._id ? -1 : a._id > b._id ? 1 : 0);

const isPlus = (t: EntryType) => t === "income" || t === "in";

/* ------------------------------------------------------------------ dates */

const pad = (n: number) => String(n).padStart(2, "0");
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${pad(last)}`, last };
}
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/* ------------------------------------------------------------------ wallets */

/** Balance of every wallet: opening + income − spending − sent + received. */
export function walletBalances(b: BookData, entries: RawEntry[]): PWalletWithBalance[] {
  const net = new Map<string, number>();
  const count = new Map<string, number>();
  const add = (id: string, v: number) => {
    net.set(id, (net.get(id) ?? 0) + v);
    count.set(id, (count.get(id) ?? 0) + 1);
  };
  for (const e of entries) {
    add(e.walletId, isPlus(e.type) ? e.amountPaise : -e.amountPaise);
    if (e.type === "transfer" && e.toWalletId) add(e.toWalletId, e.amountPaise);
  }
  return b.wallets.map((w) => ({ ...walletOut(w), isDefault: w.isDefault, openingBalancePaise: w.openingBalancePaise, balancePaise: w.openingBalancePaise + (net.get(w._id) ?? 0), entryCount: count.get(w._id) ?? 0 }));
}

/* ------------------------------------------------------------------ the home page */

function categoryTotals(entries: RawEntry[], l: Lookup, kind: "expense" | "income"): CategoryTotal[] {
  const by = new Map<string, { t: number; n: number }>();
  for (const e of entries) {
    if (e.type !== kind) continue;
    const k = e.categoryId ?? "";
    const cur = by.get(k) ?? { t: 0, n: 0 };
    cur.t += e.amountPaise;
    cur.n++;
    by.set(k, cur);
  }
  return [...by.entries()]
    .sort((a, b) => b[1].t - a[1].t)
    .map(([id, v]) => {
      const k = id ? l.category.get(id) : undefined;
      return { category: k ? categoryOut(k) : null, totalPaise: v.t, count: v.n };
    });
}

/** The home screen: balances, the month in/out, today, budgets, spending by category, recent entries. */
export function overview(b: BookData, entries: RawEntry[], today: string, month?: string): Overview {
  const l = lookup(b);
  const m = month ?? today.slice(0, 7);
  const { start, end, last } = monthRange(m);
  const prev = monthRange(shiftMonth(m, -1));
  const inMonth = entries.filter((e) => e.date >= start && e.date <= end);
  const spending = categoryTotals(inMonth, l, "expense");
  const income = categoryTotals(inMonth, l, "income");
  const incomePaise = income.reduce((a, r) => a + r.totalPaise, 0);
  const expensePaise = spending.reduce((a, r) => a + r.totalPaise, 0);
  const previousExpensePaise = entries.filter((e) => e.type === "expense" && e.date >= prev.start && e.date <= prev.end).reduce((a, e) => a + e.amountPaise, 0);

  const spentBy = new Map(spending.filter((r) => r.category).map((r) => [r.category!._id, r.totalPaise]));
  const budgets = b.categories
    .filter((k) => k.kind === "expense" && !k.isArchived && (k.monthlyBudgetPaise ?? 0) > 0)
    .map((k) => ({ category: categoryOut(k), budgetPaise: k.monthlyBudgetPaise!, spentPaise: spentBy.get(k._id) ?? 0 }));

  const days = Array.from({ length: last }, (_, i) => ({ date: `${m}-${pad(i + 1)}`, incomePaise: 0, expensePaise: 0 }));
  const todayTotals = { incomePaise: 0, expensePaise: 0 };
  for (const e of inMonth) {
    if (e.type !== "income" && e.type !== "expense") continue;
    const row = days[Number(e.date.slice(8, 10)) - 1];
    if (row) row[e.type === "income" ? "incomePaise" : "expensePaise"] += e.amountPaise;
  }
  for (const e of entries) {
    if (e.date !== today) continue;
    if (e.type === "income") todayTotals.incomePaise += e.amountPaise;
    else if (e.type === "expense") todayTotals.expensePaise += e.amountPaise;
  }

  const wallets = walletBalances(b, entries);
  return {
    month: m,
    today,
    totalBalancePaise: wallets.reduce((a, w) => a + w.balancePaise, 0),
    wallets: wallets.filter((w) => !w.isArchived || w.balancePaise !== 0),
    monthTotals: { incomePaise, expensePaise, netPaise: incomePaise - expensePaise, previousExpensePaise },
    todayTotals,
    overallBudget: b.settings.monthlyBudgetPaise ? { budgetPaise: b.settings.monthlyBudgetPaise, spentPaise: expensePaise } : null,
    budgets,
    spending,
    income,
    days,
    recent: [...entries].sort(byNewest).slice(0, 8).map((e) => toPEntry(e, l)),
    categories: b.categories.filter((k) => !k.isArchived).map(categoryOut),
  };
}

/* ------------------------------------------------------------------ the passbook */

export interface Passbook {
  book: { name: string; isMain: boolean };
  person: string;
  from: string;
  to: string;
  wallet: PWallet | null;
  openingPaise: number;
  closingPaise: number;
  totalInPaise: number;
  totalOutPaise: number;
  rows: (PEntry & { inPaise: number; outPaise: number; balancePaise: number })[];
  spending: { category: PCategory | null; totalPaise: number }[];
  wallets: PWallet[];
}

/**
 * One wallet (or all together) over a period: the opening balance, every entry in date order with
 * the balance after it, the closing balance, totals and spending by category. Money moved between
 * the person's own wallets only counts when looking at one wallet.
 */
export function passbook(b: BookData, entries: RawEntry[], from: string, to: string, walletId?: string): Passbook {
  const l = lookup(b);
  const wallet = walletId ? l.wallet.get(walletId) : undefined;
  const W = wallet?._id ?? null;

  let opening = W ? wallet!.openingBalancePaise : b.wallets.reduce((a, w) => a + w.openingBalancePaise, 0);
  for (const e of entries) {
    if (e.date >= from) continue;
    if (W) {
      if (e.walletId === W) opening += isPlus(e.type) ? e.amountPaise : -e.amountPaise;
      if (e.type === "transfer" && e.toWalletId === W) opening += e.amountPaise;
    } else if (e.type !== "transfer") opening += isPlus(e.type) ? e.amountPaise : -e.amountPaise;
  }

  const inPeriod = entries.filter((e) => e.date >= from && e.date <= to && (W ? e.walletId === W || e.toWalletId === W : e.type !== "transfer")).sort(byOldest);
  let balance = opening;
  let totalIn = 0;
  let totalOut = 0;
  const spendBy = new Map<string, { category: PCategory | null; totalPaise: number }>();
  const rows = inPeriod.map((e) => {
    let inP = 0;
    let outP = 0;
    if (W) {
      if (e.walletId === W) {
        if (isPlus(e.type)) inP = e.amountPaise;
        else outP = e.amountPaise;
      }
      if (e.type === "transfer" && e.toWalletId === W) inP += e.amountPaise;
    } else if (isPlus(e.type)) inP = e.amountPaise;
    else outP = e.amountPaise;
    balance += inP - outP;
    totalIn += inP;
    totalOut += outP;
    if (e.type === "expense" && outP) {
      const k = e.categoryId ? l.category.get(e.categoryId) : undefined;
      const key = k ? k._id : "none";
      const cur = spendBy.get(key) ?? { category: k ? categoryOut(k) : null, totalPaise: 0 };
      cur.totalPaise += outP;
      spendBy.set(key, cur);
    }
    return { ...toPEntry(e, l), inPaise: inP, outPaise: outP, balancePaise: balance };
  });

  return {
    book: { name: b.name, isMain: b.isMain },
    person: b.person,
    from,
    to,
    wallet: wallet ? walletOut(wallet) : null,
    openingPaise: opening,
    closingPaise: balance,
    totalInPaise: totalIn,
    totalOutPaise: totalOut,
    rows,
    spending: [...spendBy.values()].sort((a, c) => c.totalPaise - a.totalPaise),
    wallets: b.wallets.map(walletOut),
  };
}

/* ------------------------------------------------------------------ checking an entry */

export interface EntryInput {
  type: "expense" | "income" | "transfer";
  /** rupees, as typed ("350.50") */
  amount: string;
  date: string;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note?: string;
  /** undefined = keep the bill as it is, null = remove it */
  bill?: PBill | null;
}

/**
 * What the server would refuse, checked here so an entry made offline doesn't fail later.
 * Returns an error key (see ph.entry.v*), or null when it's fine. Hidden wallets / categories may
 * stay on an entry that already used them.
 */
export function checkEntry(b: BookData, v: EntryInput, existing?: RawEntry): "vWallet" | "vWallets" | "vCategory" | "vHidden" | "vFuture" | null {
  const l = lookup(b);
  const wallet = l.wallet.get(v.walletId);
  if (!wallet) return "vWallet";
  const kept = (id: string) => !!existing && (existing.walletId === id || existing.toWalletId === id);
  if (wallet.isArchived && !kept(wallet._id)) return "vHidden";
  const limit = new Date(Date.now() + 366 * 86_400_000).toISOString().slice(0, 10);
  if (v.date > limit) return "vFuture";
  if (v.type === "transfer") {
    const to = v.toWalletId ? l.wallet.get(v.toWalletId) : undefined;
    if (!to || to._id === wallet._id) return "vWallets";
    if (to.isArchived && !kept(to._id)) return "vHidden";
    return null;
  }
  const k = v.categoryId ? l.category.get(v.categoryId) : undefined;
  if (!k || k.kind !== v.type) return "vCategory";
  if (k.isArchived && existing?.categoryId !== k._id) return "vHidden";
  return null;
}

/** Something noted again and again (tea ₹20, auto ₹50): offered as a one-tap button. */
export interface Frequent {
  key: string;
  last: RawEntry;
  times: number;
}

/**
 * Spending noted at least three times in the last 45 days with the same amount, category, wallet
 * and note — most often first. Not what is already noted today, nor what comes from elsewhere
 * (a Mandal, udhar).
 */
export function frequentEntries(entries: RawEntry[], today: string, live: { wallets: Set<string>; categories: Set<string> }, max = 6): Frequent[] {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 45 * 86_400_000).toISOString().slice(0, 10);
  const by = new Map<string, Frequent & { today: boolean }>();
  for (const e of entries) {
    if (e.type !== "expense" || e.source || e.udhar || e.date < from || e.date > today) continue;
    if (!e.walletId || !live.wallets.has(e.walletId) || !e.categoryId || !live.categories.has(e.categoryId)) continue;
    const key = [e.amountPaise, e.categoryId, e.walletId, (e.note ?? "").trim().toLowerCase()].join("|");
    const f = by.get(key) ?? { key, last: e, times: 0, today: false };
    f.times++;
    if (e.date === today) f.today = true;
    if (e.date > f.last.date) f.last = e;
    by.set(key, f);
  }
  return [...by.values()]
    .filter((f) => f.times >= 3 && !f.today)
    .sort((a, b) => b.times - a.times || b.last.date.localeCompare(a.last.date))
    .slice(0, max)
    .map(({ key, last, times }) => ({ key, last, times }));
}

/** Something noted before, offered while adding: one tap fills the note, the category and the wallet. */
export interface Before {
  note: string;
  last: RawEntry;
  times: number;
}

/**
 * Notes used before for this kind of entry — the ones holding what is typed (or, with nothing
 * typed, the ones used most in the last 90 days) — each with the entry it was last used on.
 */
export function notedBefore(entries: RawEntry[], type: EntryType, typed: string, today: string, live: { wallets: Set<string>; categories: Set<string> }, max = 5): Before[] {
  const q = typed.trim().toLocaleLowerCase();
  const from = shiftDay(today, -90);
  const by = new Map<string, Before>();
  for (const e of entries) {
    const note = e.note?.trim();
    if (!note || e.type !== type || e.source || e.udhar || !e.categoryId || !live.categories.has(e.categoryId) || !live.wallets.has(e.walletId)) continue;
    const key = note.toLocaleLowerCase();
    if (q ? !key.includes(q) : e.date < from) continue;
    const b = by.get(key) ?? { note, last: e, times: 0 };
    b.times++;
    if (byNewest(e, b.last) < 0) {
      b.last = e;
      b.note = note;
    }
    by.set(key, b);
  }
  // nothing left to fill in once it is typed in full
  if (by.size === 1 && q && by.has(q)) return [...by.values()];
  return [...by.values()].sort((a, b) => Number(b.note.toLocaleLowerCase().startsWith(q)) - Number(a.note.toLocaleLowerCase().startsWith(q)) || b.times - a.times || byNewest(a.last, b.last)).slice(0, max);
}

/** Spending in a period, and in the same days one month earlier (1–12 Dec → 1–12 Nov). */
export function spentAgainstLastMonth(entries: RawEntry[], from: string, to: string) {
  const back = (d: string) => {
    const r = monthRange(shiftMonth(d.slice(0, 7), -1));
    // the last day of a month stands for the last day of the one before (31 Dec → 30 Nov)
    return d === monthRange(d.slice(0, 7)).end || Number(d.slice(8, 10)) > r.last ? r.end : `${r.start.slice(0, 8)}${d.slice(8, 10)}`;
  };
  const sum = (a: string, b: string) => entries.reduce((t, e) => (e.type === "expense" && e.date >= a && e.date <= b ? t + e.amountPaise : t), 0);
  return { nowPaise: sum(from, to), beforePaise: sum(back(from), back(to)) };
}

/** The Monday of the week a day is in. */
export const mondayOf = (d: string) => shiftDay(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

/**
 * A week, Monday to Sunday: what was spent each day and altogether, against the week before —
 * up to the same day while the week isn't over (Mon–Wed against Mon–Wed).
 */
export function weekSpending(entries: RawEntry[], monday: string, today: string) {
  const sunday = shiftDay(monday, 6);
  const until = today < sunday ? today : sunday;
  const before = shiftDay(until, -7);
  const from = shiftDay(monday, -7);
  const days = Array.from({ length: 7 }, (_, i) => ({ date: shiftDay(monday, i), paise: 0 }));
  let beforePaise = 0;
  for (const e of entries) {
    if (e.type !== "expense") continue;
    if (e.date >= monday && e.date <= sunday) days[Math.round((Date.parse(e.date) - Date.parse(monday)) / 86_400_000)].paise += e.amountPaise;
    else if (e.date >= from && e.date <= before) beforePaise += e.amountPaise;
  }
  const spentPaise = days.reduce((a, d) => a + d.paise, 0);
  return { monday, sunday, days, spentPaise, beforePaise, over: today >= sunday };
}
