/**
 * Personal Hisab offline, part 2: everything besides entries — wallets, categories, budgets,
 * default picks, reminders and books — checked and applied on the device the way the API does,
 * and the sums for the remaining pages (reports, entry lists, reminders). Pure functions only;
 * ./store queues the requests and sends them.
 *
 * Keep in step with mandal-hisab-backend: personal.service (wallets, categories, settings,
 * summary, listEntries), personal-reminders.service (reminderOut, markPaid, skip, later) and
 * personal-books.service. tests/unit/personal-offline-local.test.ts checks the rules.
 */
import type { Tone } from "@/lib/tones";
import type { CategoryTotal, EntryList, EntryType, PCategory, PEntry, PReminder, Repeat, ReminderList, Summary, UpiApp, WalletGoal, WalletKind } from "../types";
import { byNewest, lookup, newObjectId, rupeesToPaise, toPEntry, type BookData, type RawEntry, type RawHousehold, type RawOccasion, type RawUdhar, type SyncWallet, udharBalance } from "./model";
import { addedBy, isJoined, joinedMay } from "../family-rules";
import { emiCovers, LOAN_KINDS, type RawLoan } from "./loans";
import { HOUSEHOLD_KINDS, HOUSEHOLD_UNITS, monthBill } from "./household";

/* ------------------------------------------------------------------ books */

export interface PBook {
  _id: string;
  name: string;
  isMain: boolean;
  /** a family book */
  shared?: boolean;
  /** false: a family book someone else owns */
  mine?: boolean;
}
export interface BookList {
  activeId: string;
  max: number;
  books: PBook[];
}

/** The starter wallets and categories a new book gets — the same as the API's (personal.service STARTER_*). */
export const STARTER_WALLETS: { key: string; name: string; kind: WalletKind }[] = [
  { key: "cash", name: "Cash", kind: "cash" },
  { key: "bank", name: "Bank / UPI", kind: "bank" },
];
export const STARTER_CATEGORIES: { kind: "expense" | "income"; key: string; name: string; tone: Tone; icon: string }[] = [
  { kind: "expense", key: "food", name: "Food & dining", tone: "orange", icon: "utensils" },
  { kind: "expense", key: "groceries", name: "Groceries", tone: "emerald", icon: "shopping-cart" },
  { kind: "expense", key: "transport", name: "Travel & fuel", tone: "sky", icon: "fuel" },
  { kind: "expense", key: "bills", name: "Bills & recharge", tone: "violet", icon: "receipt" },
  { kind: "expense", key: "home", name: "Rent & home", tone: "indigo", icon: "house" },
  { kind: "expense", key: "shopping", name: "Shopping", tone: "pink", icon: "shopping-bag" },
  { kind: "expense", key: "health", name: "Health & medicine", tone: "rose", icon: "heart-pulse" },
  { kind: "expense", key: "education", name: "Education", tone: "sky", icon: "graduation-cap" },
  { kind: "expense", key: "family", name: "Family & gifts", tone: "amber", icon: "gift" },
  { kind: "expense", key: "festival", name: "Festivals & religious", tone: "orange", icon: "sparkles" },
  { kind: "expense", key: "savings", name: "Mandal hapta & savings", tone: "emerald", icon: "hand-coins" },
  { kind: "expense", key: "loan", name: "Loan & EMI", tone: "slate", icon: "landmark" },
  { kind: "expense", key: "other", name: "Other expense", tone: "slate", icon: "circle-ellipsis" },
  { kind: "income", key: "salary", name: "Salary", tone: "emerald", icon: "briefcase" },
  { kind: "income", key: "business", name: "Business", tone: "indigo", icon: "store" },
  { kind: "income", key: "interest", name: "Interest", tone: "violet", icon: "percent" },
  { kind: "income", key: "gift", name: "Gifts received", tone: "pink", icon: "gift" },
  { kind: "income", key: "refund", name: "Refund", tone: "sky", icon: "undo" },
  { kind: "income", key: "other_income", name: "Other income", tone: "slate", icon: "coins" },
];

/** A new book made on the device: its starter wallets and categories with ids made here (sent with it). */
export function newBookData(user: string, id: string, name: string, person: string): { book: BookData; starter: { wallets: Record<string, string>; categories: Record<string, string> } } {
  const wallets: SyncWallet[] = STARTER_WALLETS.map((w) => ({ _id: newObjectId(), name: w.name, key: w.key, kind: w.kind, upiApp: null, isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 }));
  const categories: PCategory[] = STARTER_CATEGORIES.map((k) => ({ _id: newObjectId(), kind: k.kind, name: k.name, key: k.key, tone: k.tone, icon: k.icon, monthlyBudgetPaise: null, isArchived: false }));
  return {
    book: { user, bookId: id, name, isMain: false, person, serverTime: null, wallets, categories, settings: { monthlyBudgetPaise: null, budgetAlerts: true }, reminders: { reminders: [], alerts: [] }, reminderDocs: [], household: [], udhar: [], occasions: [], loans: [], mandalSync: { available: false, enabled: false, walletId: null, fromDate: null, mandals: [] }, mandalNames: {} },
    starter: { wallets: Object.fromEntries(STARTER_WALLETS.map((w, i) => [w.key, wallets[i]._id])), categories: Object.fromEntries(STARTER_CATEGORIES.map((k, i) => [k.key, categories[i]._id])) },
  };
}

/* ------------------------------------------------------------------ reminders */

/** A reminder as stored (GET /me/personal/sync reminderDocs). */
export interface RawReminder {
  _id: string;
  kind: "pay" | "receive";
  title: string;
  note: string | null;
  person: string | null;
  phone: string | null;
  amountPaise: number | null;
  categoryId: string | null;
  walletId: string | null;
  repeat: Repeat;
  dueDate: string;
  time: string;
  anchorDay: number;
  remindBeforeMinutes: number;
  notifiedFor: string | null;
  isActive: boolean;
  lastPaidDate: string | null;
}

const IST_OFFSET_MIN = 330;
const DAY = 86_400_000;
const dayMs = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
function clamped(y: number, m: number, day: number) {
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return iso(Date.UTC(yy, mm, Math.min(day, daysIn(yy, mm))));
}
/** India time: the due moment of a calendar day + "HH:mm". */
export const dueAt = (date: string, time: string) => {
  const [h, m] = time.split(":").map(Number);
  return dayMs(date) + (h * 60 + m - IST_OFFSET_MIN) * 60_000;
};
/** The next due date (monthly / yearly keep the anchor day: 31 Jan → 28 Feb → 31 Mar). */
export function nextDue(d: string, repeat: Repeat, anchorDay: number): string {
  if (repeat === "weekly") return iso(dayMs(d) + 7 * DAY);
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1;
  if (repeat === "monthly") return clamped(y, m + 1, anchorDay);
  if (repeat === "yearly") return clamped(y + 1, m, anchorDay);
  return d;
}

/** How a reminder shows: the same as the API's reminderOut, worked out now. */
export function reminderView(r: RawReminder, b: BookData, today: string, now = Date.now()): PReminder {
  const l = lookup(b);
  const cat = r.categoryId ? l.category.get(r.categoryId) : undefined;
  const wallet = r.walletId ? l.wallet.get(r.walletId) : undefined;
  const due = dueAt(r.dueDate, r.time);
  const daysLeft = Math.round((dayMs(r.dueDate) - dayMs(today)) / DAY);
  return {
    _id: r._id,
    kind: r.kind,
    title: r.title,
    note: r.note,
    person: r.person,
    phone: r.phone,
    amountPaise: r.amountPaise,
    category: cat ? { _id: cat._id, name: cat.name, key: cat.key, tone: cat.tone, icon: cat.icon, kind: cat.kind } : null,
    wallet: wallet ? { _id: wallet._id, name: wallet.name, key: wallet.key, kind: wallet.kind } : null,
    repeat: r.repeat,
    dueDate: r.dueDate,
    time: r.time,
    dueAt: new Date(due).toISOString(),
    remindBeforeMinutes: r.remindBeforeMinutes,
    remindAt: new Date(due - r.remindBeforeMinutes * 60_000).toISOString(),
    notified: r.notifiedFor === r.dueDate,
    isActive: r.isActive,
    daysLeft,
    status: !r.isActive ? "done" : due < now ? "overdue" : daysLeft <= 0 ? "today" : daysLeft <= 7 ? "soon" : "later",
    lastPaidDate: r.lastPaidDate,
  };
}

/** Reminders soonest first, finished ones last, and the latest alerts (from the last sync). */
export function reminderList(b: BookData, today: string, now = Date.now()): ReminderList {
  const rows = [...(b.reminderDocs ?? [])].sort((a, c) => Number(c.isActive) - Number(a.isActive) || (a.dueDate === c.dueDate ? (a.time < c.time ? -1 : a.time > c.time ? 1 : 0) : a.dueDate < c.dueDate ? -1 : 1));
  return { reminders: rows.map((r) => reminderView(r, b, today, now)), alerts: b.reminders?.alerts ?? [] };
}

/* ------------------------------------------------------------------ reports and lists */

function totals(entries: RawEntry[], b: BookData, kind: "expense" | "income"): CategoryTotal[] {
  const l = lookup(b);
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
    .sort((x, y) => y[1].t - x[1].t)
    .map(([id, v]) => {
      const k = id ? l.category.get(id) : undefined;
      return { category: k ? { _id: k._id, kind: k.kind, name: k.name, key: k.key, tone: k.tone, icon: k.icon, monthlyBudgetPaise: k.monthlyBudgetPaise, isArchived: k.isArchived } : null, totalPaise: v.t, count: v.n };
    });
}

/** Any date range: totals, spending and income by category, month by month (one category / wallet optional). */
export function summary(b: BookData, entries: RawEntry[], from: string, to: string, only: { categoryId?: string; walletId?: string } = {}): Summary {
  const rows = entries.filter((e) => (e.type === "income" || e.type === "expense") && e.date >= from && e.date <= to && (!only.categoryId || e.categoryId === only.categoryId) && (!only.walletId || e.walletId === only.walletId));
  const spending = totals(rows, b, "expense");
  const income = totals(rows, b, "income");
  const months = new Map<string, { month: string; incomePaise: number; expensePaise: number }>();
  for (const e of rows) {
    const m = e.date.slice(0, 7);
    const row = months.get(m) ?? { month: m, incomePaise: 0, expensePaise: 0 };
    row[e.type === "income" ? "incomePaise" : "expensePaise"] += e.amountPaise;
    months.set(m, row);
  }
  const incomePaise = income.reduce((a, r) => a + r.totalPaise, 0);
  const expensePaise = spending.reduce((a, r) => a + r.totalPaise, 0);
  return {
    from,
    to,
    totals: { incomePaise, expensePaise, netPaise: incomePaise - expensePaise },
    spending,
    income,
    months: [...months.values()].sort((x, y) => (x.month < y.month ? -1 : 1)).map((m) => ({ ...m, netPaise: m.incomePaise - m.expensePaise })),
  };
}

export interface EntryFilter {
  from?: string;
  to?: string;
  /** a type, or "mandal": only entries copied from Mandals */
  type?: EntryType | "mandal" | "";
  walletId?: string;
  categoryId?: string;
  /** a family book: only what this person added */
  by?: string;
  q?: string;
  /** what the search also looks in besides the note (the category's and wallet's names, in the person's language) */
  words?: (e: RawEntry) => string;
}

/** Entries matching a filter, newest first, a page at a time, with totals for all that match. */
export function entryList(b: BookData, entries: RawEntry[], f: EntryFilter, page = 1, pageSize = 50): EntryList {
  const q = f.q?.trim().toLocaleLowerCase();
  const rows = entries
    .filter(
      (e) =>
        (!f.from || e.date >= f.from) &&
        (!f.to || e.date <= f.to) &&
        (!f.type || (f.type === "mandal" ? !!e.source : e.type === f.type)) &&
        (!f.walletId || e.walletId === f.walletId || e.toWalletId === f.walletId) &&
        (!f.categoryId || e.categoryId === f.categoryId) &&
        (!f.by || (!!b.family && addedBy(e, b.family) === f.by)) &&
        (!q || `${e.note ?? ""} ${f.words?.(e) ?? ""}`.toLocaleLowerCase().includes(q) || (/^\d+(\.\d+)?$/.test(q) && e.amountPaise === rupeesToPaise(q))),
    )
    .sort(byNewest);
  const sum = (t: EntryType) => rows.filter((e) => e.type === t).reduce((a, e) => a + e.amountPaise, 0);
  const l = lookup(b);
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize).map((e) => toPEntry(e, l)),
    total: rows.length,
    page,
    pageSize,
    totals: { incomePaise: sum("income"), expensePaise: sum("expense"), transferPaise: sum("transfer"), inPaise: sum("in"), outPaise: sum("out"), netPaise: sum("income") - sum("expense") },
  };
}

/** Every matching entry as a CSV table, oldest first (the same columns as the API's download). */
export function entriesCsv(b: BookData, entries: RawEntry[], f: EntryFilter): string {
  const all = entryList(b, entries, f, 1, Number.MAX_SAFE_INTEGER).items.reverse();
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rupees = (p: number) => (p / 100).toFixed(2);
  const lines = [["Date", "Type", "Category", "Wallet", "To wallet", "Note", "Money in", "Money out"]];
  for (const e of all) {
    const isIn = e.type === "income" || e.type === "in";
    const isOut = e.type === "expense" || e.type === "out";
    const what = e.mandal ? `${e.mandal.name ?? "Mandal"}: ${e.mandal.kind.replace(/_/g, " ")}${e.type === "in" || e.type === "out" ? " (not income/spending)" : ""}` : (e.category?.name ?? "");
    lines.push([e.date, e.type, what, e.wallet?.name ?? "", e.toWallet?.name ?? "", e.note ?? "", isIn ? rupees(e.amountPaise) : "", isOut ? rupees(e.amountPaise) : ""]);
  }
  return lines.map((r) => r.map(cell).join(",")).join("\n");
}

/** One entry by id (for pages that open one). */
export const findEntry = (b: BookData, entries: RawEntry[], id: string): PEntry | null => {
  const e = entries.find((x) => x._id === id);
  return e ? toPEntry(e, lookup(b)) : null;
};

/* ------------------------------------------------------------------ changes, as the API makes them */

export type Body = Record<string, unknown>;
export interface Local {
  book: BookData;
  entries: RawEntry[];
}
/** What applying a request on the device gives: the new copy, the body to send (ids added), or why it can't be done. */
export type Applied = { ok: true; book: BookData; body: Body; addEntry?: RawEntry; dropEntryIds?: string[]; data?: unknown; title: string; amountPaise?: number } | { ok: false; error: MsgKey };

/** Messages the device can refuse with (keys in phOff.*). */
export type MsgKey = "vNotReady" | "vName" | "vNameTaken" | "vKeepOneWallet" | "vNotFound" | "vCategoryKind" | "vBudgetIncome" | "vAmount" | "vRemDone" | "vRemPart" | "vRemRest" | "vRemLater" | "vRemLaterRepeat" | "vRemSkip" | "vAddWallet" | "vCategory" | "vTitle" | "vBookName" | "vBookTaken" | "vBookMax" | "vBookMain" | "vBookConfirm" | "vHhQty" | "vHhMax" | "vHhPaid" | "vUdMax" | "vPhone" | "vOcDates" | "vOcMax" | "vNudgeMain" | "vWeeklyMain" | "vFamilyOwner" | "vEmiLow" | "vLoanMax" | "vLoanDate" | "vGoal" | "guestBook";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const paise = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? rupeesToPaise(v) : null);
const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** a goal as sent ({ target: "20000", by }) → as kept ({ targetPaise, by }); undefined = not sent; false = not valid */
function goalOf(v: unknown): WalletGoal | null | undefined | false {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const g = v as { target?: unknown; by?: unknown };
  const target = paise(g.target);
  if (!target || target <= 0) return false;
  const by = typeof g.by === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g.by) ? g.by : null;
  return { targetPaise: target, by };
}

function walletCreate(l: Local, body: Body): Applied {
  const name = str(body.name);
  if (!name) return { ok: false, error: "vName" };
  if (l.book.wallets.some((w) => same(w.name, name))) return { ok: false, error: "vNameTaken" };
  const id = typeof body.id === "string" ? body.id : newObjectId();
  const kind = (body.kind as WalletKind) ?? "cash";
  const goal = goalOf(body.goal);
  if (goal === false) return { ok: false, error: "vGoal" };
  const w: SyncWallet = { _id: id, name, key: null, kind, upiApp: kind === "upi" ? ((body.upiApp as UpiApp | null) ?? null) : null, isArchived: false, openingBalancePaise: paise(body.openingBalance) ?? 0, balancePaise: 0, entryCount: 0, goal: goal ?? null };
  return { ok: true, book: { ...l.book, wallets: [...l.book.wallets, w] }, body: { ...body, id }, data: { wallet: w }, title: name };
}

function walletUpdate(l: Local, id: string, body: Body): Applied {
  const w = l.book.wallets.find((x) => x._id === id);
  if (!w) return { ok: false, error: "vNotFound" };
  if (body.isArchived === true && !w.isArchived && l.book.wallets.filter((x) => !x.isArchived).length <= 1) return { ok: false, error: "vKeepOneWallet" };
  const next: SyncWallet = { ...w };
  if (body.name !== undefined && str(body.name) !== w.name) {
    if (!str(body.name)) return { ok: false, error: "vName" };
    if (l.book.wallets.some((x) => x._id !== id && same(x.name, str(body.name)))) return { ok: false, error: "vNameTaken" };
    next.name = str(body.name);
    next.key = null; // renamed: the person's own name in every language
  }
  if (body.kind !== undefined) next.kind = body.kind as WalletKind;
  if (next.kind !== "upi") next.upiApp = null;
  else if (body.upiApp !== undefined) next.upiApp = (body.upiApp as UpiApp | null) ?? null;
  if (body.openingBalance !== undefined) next.openingBalancePaise = paise(body.openingBalance) ?? 0;
  if (typeof body.openingPaise === "number") next.openingBalancePaise = body.openingPaise;
  const goal = goalOf(body.goal);
  if (goal === false) return { ok: false, error: "vGoal" };
  if (goal !== undefined) next.goal = goal;
  if (body.isArchived !== undefined) {
    next.isArchived = !!body.isArchived;
    if (next.isArchived) next.isDefault = false;
  }
  return { ok: true, book: { ...l.book, wallets: l.book.wallets.map((x) => (x._id === id ? next : x)) }, body, data: { wallet: next }, title: next.key ? w.name : next.name };
}

/** Delete an unused wallet; one with entries is hidden instead, so past entries keep it. */
function walletDelete(l: Local, id: string): Applied {
  const w = l.book.wallets.find((x) => x._id === id);
  if (!w) return { ok: false, error: "vNotFound" };
  if (!w.isArchived && l.book.wallets.filter((x) => !x.isArchived).length <= 1) return { ok: false, error: "vKeepOneWallet" };
  const used = l.entries.some((e) => e.walletId === id || e.toWalletId === id);
  const wallets = used ? l.book.wallets.map((x) => (x._id === id ? { ...x, isArchived: true, isDefault: false } : x)) : l.book.wallets.filter((x) => x._id !== id);
  return { ok: true, book: { ...l.book, wallets }, body: {}, data: { deleted: !used, archived: used }, title: w.name };
}

function categoryCreate(l: Local, body: Body): Applied {
  const name = str(body.name);
  const kind = body.kind === "income" ? "income" : "expense";
  if (!name) return { ok: false, error: "vName" };
  if (l.book.categories.some((k) => k.kind === kind && same(k.name, name))) return { ok: false, error: "vNameTaken" };
  const id = typeof body.id === "string" ? body.id : newObjectId();
  const budget = kind === "expense" ? paise(body.monthlyBudget) : null;
  const k: PCategory = { _id: id, kind, name, key: null, tone: ((body.tone as Tone) ?? "slate") as Tone, icon: (body.icon as string) ?? null, monthlyBudgetPaise: budget || null, isArchived: false };
  return { ok: true, book: { ...l.book, categories: [...l.book.categories, k] }, body: { ...body, id }, data: { category: k }, title: name };
}

function categoryUpdate(l: Local, id: string, body: Body): Applied {
  const k = l.book.categories.find((x) => x._id === id);
  if (!k) return { ok: false, error: "vNotFound" };
  const next: PCategory = { ...k };
  if (body.name !== undefined && str(body.name) !== k.name) {
    if (!str(body.name)) return { ok: false, error: "vName" };
    if (l.book.categories.some((x) => x._id !== id && x.kind === k.kind && same(x.name, str(body.name)))) return { ok: false, error: "vNameTaken" };
    next.name = str(body.name);
    next.key = null;
  }
  if (body.tone !== undefined) next.tone = body.tone as Tone;
  if (body.icon !== undefined) next.icon = body.icon as string;
  if (body.monthlyBudget !== undefined) {
    const b = paise(body.monthlyBudget);
    if (k.kind !== "expense" && b) return { ok: false, error: "vBudgetIncome" };
    next.monthlyBudgetPaise = b || null;
  }
  if (body.isArchived !== undefined) {
    next.isArchived = !!body.isArchived;
    if (next.isArchived) next.isDefault = false;
  }
  return { ok: true, book: { ...l.book, categories: l.book.categories.map((x) => (x._id === id ? next : x)) }, body, data: { category: next }, title: next.key ? k.name : next.name };
}

function categoryDelete(l: Local, id: string): Applied {
  const k = l.book.categories.find((x) => x._id === id);
  if (!k) return { ok: false, error: "vNotFound" };
  const used = l.entries.some((e) => e.categoryId === id);
  const categories = used ? l.book.categories.map((x) => (x._id === id ? { ...x, isArchived: true, isDefault: false } : x)) : l.book.categories.filter((x) => x._id !== id);
  return { ok: true, book: { ...l.book, categories }, body: {}, data: { deleted: !used, archived: used }, title: k.name };
}

/** Overall budget, budget alerts, and the wallet / categories new entries start with. */
function settingsUpdate(l: Local, body: Body): Applied {
  let { book } = l;
  if (body.monthlyBudget !== undefined) book = { ...book, settings: { ...book.settings, monthlyBudgetPaise: paise(body.monthlyBudget) || null } };
  if (body.budgetAlerts !== undefined) book = { ...book, settings: { ...book.settings, budgetAlerts: !!body.budgetAlerts } };
  if (body.nudgeTime !== undefined) {
    if (!book.isMain) return { ok: false, error: "vNudgeMain" };
    if (body.nudgeTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.nudgeTime))) return { ok: false, error: "vNotFound" };
    book = { ...book, settings: { ...book.settings, nudgeTime: (body.nudgeTime as string | null) ?? null } };
  }
  if (body.salaryDay !== undefined) {
    const d = body.salaryDay;
    if (d !== null && !(Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 31)) return { ok: false, error: "vNotFound" };
    book = { ...book, settings: { ...book.settings, salaryDay: d as number | null } };
  }
  if (body.weekly !== undefined) {
    if (!book.isMain) return { ok: false, error: "vWeeklyMain" };
    book = { ...book, settings: { ...book.settings, weekly: !!body.weekly } };
  }
  if (body.defaultWalletId !== undefined) {
    const id = body.defaultWalletId as string | null;
    if (id && !book.wallets.some((w) => w._id === id && !w.isArchived)) return { ok: false, error: "vNotFound" };
    book = { ...book, wallets: book.wallets.map((w) => ({ ...w, isDefault: !!id && w._id === id })) };
  }
  for (const [field, kind] of [["defaultExpenseCategoryId", "expense"], ["defaultIncomeCategoryId", "income"]] as const) {
    if (body[field] === undefined) continue;
    const id = body[field] as string | null;
    if (id && !book.categories.some((k) => k._id === id && k.kind === kind && !k.isArchived)) return { ok: false, error: "vCategoryKind" };
    book = { ...book, categories: book.categories.map((k) => (k.kind === kind ? { ...k, isDefault: !!id && k._id === id } : k)) };
  }
  return { ok: true, book, body, title: "" };
}

function reminderFields(l: Local, body: Body, base?: RawReminder): RawReminder | MsgKey {
  const title = str(body.title);
  if (!title) return "vTitle";
  const kind = body.kind === "receive" ? "receive" : "pay";
  const categoryId = (body.categoryId as string) || null;
  if (categoryId) {
    const k = l.book.categories.find((x) => x._id === categoryId);
    if (!k) return "vNotFound";
    if (kind === "receive" ? k.kind !== "income" : k.kind !== "expense") return "vCategoryKind";
  }
  const walletId = (body.walletId as string) || null;
  if (walletId && !l.book.wallets.some((w) => w._id === walletId)) return "vNotFound";
  const dueDate = String(body.dueDate);
  const time = String(body.time);
  const before = Number(body.remindBeforeMinutes);
  const sameDue = !!base && base.dueDate === dueDate && base.time === time && base.remindBeforeMinutes === before;
  return {
    _id: base?._id ?? (typeof body.id === "string" ? body.id : newObjectId()),
    kind,
    title,
    note: str(body.note) || null,
    person: kind === "receive" ? str(body.person) || null : null,
    phone: kind === "receive" ? str(body.phone) || null : null,
    amountPaise: paise(body.amount),
    categoryId,
    walletId,
    repeat: body.repeat as Repeat,
    dueDate,
    time,
    anchorDay: Number(dueDate.slice(8, 10)),
    remindBeforeMinutes: before,
    notifiedFor: sameDue ? base!.notifiedFor : null,
    isActive: body.isActive === undefined ? (base?.isActive ?? true) : !!body.isActive,
    lastPaidDate: base?.lastPaidDate ?? null,
  };
}

const withReminder = (b: BookData, r: RawReminder): BookData => ({ ...b, reminderDocs: [...(b.reminderDocs ?? []).filter((x) => x._id !== r._id), r] });

/** Move to the next due date (repeating), or finish (one-time). */
function advance(r: RawReminder, paidDate?: string): RawReminder {
  const next: RawReminder = { ...r, notifiedFor: null, ...(paidDate ? { lastPaidDate: paidDate } : {}) };
  if (r.repeat === "once") next.isActive = false;
  else next.dueDate = nextDue(r.dueDate, r.repeat, r.anchorDay);
  return next;
}

/** "Paid" / "Received": optionally the entry, then the next due date (as markPaid does). */
function reminderPaid(l: Local, r: RawReminder, body: Body, today: string): Applied {
  if (!r.isActive) return { ok: false, error: "vRemDone" };
  const receive = r.kind === "receive";
  const date = (body.date as string) || today;
  const amount = paise(body.amount) ?? r.amountPaise;
  if (body.partial) {
    if (!receive || r.repeat !== "once") return { ok: false, error: "vRemPart" };
    if (!paise(body.amount) || !r.amountPaise || paise(body.amount)! >= r.amountPaise) return { ok: false, error: "vRemPart" };
    if (!body.nextDueDate || String(body.nextDueDate) < today) return { ok: false, error: "vRemRest" };
  }
  let addEntry: RawEntry | undefined;
  let out: Body = body;
  if (body.record !== false) {
    const categoryId = (body.categoryId as string) || r.categoryId;
    if (!amount) return { ok: false, error: "vAmount" };
    if (!categoryId) return { ok: false, error: "vCategory" };
    const walletId = (body.walletId as string) || r.walletId || l.book.wallets.find((w) => w.isDefault && !w.isArchived)?._id || l.book.wallets.find((w) => !w.isArchived)?._id;
    if (!walletId) return { ok: false, error: "vAddWallet" };
    const id = typeof body.entryId === "string" ? body.entryId : newObjectId();
    addEntry = { _id: id, type: receive ? "income" : "expense", amountPaise: amount, date, walletId, toWalletId: null, categoryId, note: receive && r.person ? `${r.title} · ${r.person}` : r.title, bill: null, source: null, createdAt: new Date().toISOString() };
    out = { ...body, entryId: id };
  }
  let next: RawReminder;
  if (body.partial) {
    const dueDate = String(body.nextDueDate);
    next = { ...r, amountPaise: r.amountPaise! - paise(body.amount)!, dueDate, anchorDay: Number(dueDate.slice(8, 10)), notifiedFor: null, lastPaidDate: date };
  } else next = advance(r, date);
  return { ok: true, book: withReminder(l.book, next), body: out, addEntry, title: r.title, amountPaise: addEntry?.amountPaise };
}

/** "Not yet — remind me again on …": move this time's due date (the repeat schedule stays). */
function reminderLater(l: Local, r: RawReminder, body: Body, now: number): Applied {
  if (!r.isActive) return { ok: false, error: "vRemDone" };
  const dueDate = String(body.dueDate);
  const time = (body.time as string) || r.time;
  if (dueAt(dueDate, time) <= now) return { ok: false, error: "vRemLater" };
  if (r.repeat !== "once" && dueDate >= nextDue(r.dueDate, r.repeat, r.anchorDay)) return { ok: false, error: "vRemLaterRepeat" };
  const next: RawReminder = { ...r, dueDate, time, notifiedFor: null, ...(r.repeat === "once" ? { anchorDay: Number(dueDate.slice(8, 10)) } : {}) };
  return { ok: true, book: withReminder(l.book, next), body, title: r.title };
}

/* ------------------------------------------------------------------ household (personal-household.service) */

const HH_MAX = 30;
const isQty = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const withHousehold = (b: BookData, h: RawHousehold): BookData => ({ ...b, household: (b.household ?? []).some((x) => x._id === h._id) ? b.household!.map((x) => (x._id === h._id ? h : x)) : [...(b.household ?? []), h] });

function householdFields(l: Local, body: Body, base?: RawHousehold): RawHousehold | MsgKey {
  const has = (k: string) => body[k] !== undefined;
  const name = has("name") ? str(body.name) : (base?.name ?? "");
  if (!name || name.length > 40) return "vName";
  const kind = (has("kind") ? body.kind : base?.kind) as RawHousehold["kind"];
  const unit = (has("unit") ? body.unit : base?.unit) as RawHousehold["unit"];
  const pricing = (has("pricing") ? body.pricing : base?.pricing) as RawHousehold["pricing"];
  if (!HOUSEHOLD_KINDS.includes(kind) || !HOUSEHOLD_UNITS.includes(unit) || (pricing !== "unit" && pricing !== "month")) return "vNotFound";
  const qty = has("qty") ? body.qty : base?.qty;
  if (!isQty(qty)) return "vHhQty";
  const categoryId = has("categoryId") ? (body.categoryId as string) : (base?.categoryId ?? null);
  if (!categoryId) return "vCategory";
  const k = l.book.categories.find((x) => x._id === categoryId);
  if (!k) return "vNotFound";
  if (k.kind !== "expense") return "vCategoryKind";
  const walletId = has("walletId") ? (body.walletId as string) || null : (base?.walletId ?? null);
  if (walletId && !l.book.wallets.some((w) => w._id === walletId)) return "vNotFound";
  const cut = has("cutPerLeave") ? (paise(body.cutPerLeave) ?? 0) : (base?.cutPerLeavePaise ?? 0);
  return {
    _id: base?._id ?? (typeof body.id === "string" ? body.id : newObjectId()),
    name,
    kind,
    unit,
    pricing,
    qty: qty as number,
    ratePaise: has("rate") ? (paise(body.rate) ?? 0) : (base?.ratePaise ?? 0),
    cutPerLeavePaise: pricing === "month" ? cut : 0,
    offDays: has("offDays") ? [...new Set(body.offDays as number[])].sort() : (base?.offDays ?? []),
    startDate: has("startDate") ? String(body.startDate) : base!.startDate,
    days: base?.days ?? {},
    paid: base?.paid ?? {},
    categoryId,
    walletId,
    isArchived: has("isArchived") ? !!body.isArchived : (base?.isArchived ?? false),
  };
}

function householdRequest(l: Local, id: string | undefined, action: string | undefined, method: string, body: Body, today: string): Applied {
  const list = l.book.household ?? [];
  if (!id && method === "POST") {
    if (list.filter((x) => !x.isArchived).length >= HH_MAX) return { ok: false, error: "vHhMax" };
    if (!body.startDate) return { ok: false, error: "vNotFound" };
    const h = householdFields(l, body);
    return typeof h === "string" ? { ok: false, error: h } : { ok: true, book: withHousehold(l.book, h), body: { ...body, id: h._id }, data: { item: h }, title: h.name };
  }
  const h = list.find((x) => x._id === id);
  if (!h) return { ok: false, error: "vNotFound" };
  if (!action && method === "PATCH") {
    const next = householdFields(l, body, h);
    return typeof next === "string" ? { ok: false, error: next } : { ok: true, book: withHousehold(l.book, next), body, data: { item: next }, title: next.name };
  }
  if (!action && method === "DELETE") return { ok: true, book: { ...l.book, household: list.filter((x) => x._id !== id) }, body: {}, title: h.name };
  if (action === "days" && method === "POST") {
    const dates = body.dates as string[];
    if (!Array.isArray(dates) || !dates.length || dates.length > 62 || dates.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) return { ok: false, error: "vNotFound" };
    if (body.qty !== null && !isQty(body.qty)) return { ok: false, error: "vHhQty" };
    const days = { ...h.days };
    for (const d of dates) {
      if (body.qty === null) delete days[d];
      else days[d] = body.qty as number;
    }
    return { ok: true, book: withHousehold(l.book, { ...h, days }), body, title: h.name };
  }
  if (action === "pay" && method === "POST") {
    const month = String(body.month);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "vNotFound" };
    const before = h.paid[month];
    if (before && before.entryId !== body.entryId && l.entries.some((e) => e._id === before.entryId)) return { ok: false, error: "vHhPaid" };
    const amount = paise(body.amount) ?? monthBill(h, month).amountPaise;
    if (!amount) return { ok: false, error: "vAmount" };
    if (!h.categoryId || !l.book.categories.some((k) => k._id === h.categoryId)) return { ok: false, error: "vCategory" };
    const walletId = (body.walletId as string) || h.walletId || l.book.wallets.find((w) => w.isDefault && !w.isArchived)?._id || l.book.wallets.find((w) => !w.isArchived)?._id;
    if (!walletId) return { ok: false, error: "vAddWallet" };
    const entryId = typeof body.entryId === "string" ? body.entryId : newObjectId();
    const date = (body.date as string) || today;
    const addEntry: RawEntry = { _id: entryId, type: "expense", amountPaise: amount, date, walletId, toWalletId: null, categoryId: h.categoryId, note: `${h.name} · ${month}`, bill: null, source: null, createdAt: new Date().toISOString() };
    const next = { ...h, paid: { ...h.paid, [month]: { entryId, amountPaise: amount, date } } };
    return { ok: true, book: withHousehold(l.book, next), body: { ...body, entryId }, addEntry, title: h.name, amountPaise: amount };
  }
  return { ok: false, error: "vNotFound" };
}

/* ------------------------------------------------------------------ udhar (personal-udhar.service) */

const UD_MAX = 200;
const isPhone = (v: unknown) => v === null || v === undefined || v === "" || (typeof v === "string" && /^[+0-9 ()-]{7,20}$/.test(v.trim()));
const phoneOf = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const withUdhar = (b: BookData, u: RawUdhar): BookData => ({ ...b, udhar: [u, ...(b.udhar ?? []).filter((x) => x._id !== u._id)] });

function udharRequest(l: Local, id: string | undefined, action: string | undefined, sub: string | undefined, method: string, body: Body): Applied {
  const list = l.book.udhar ?? [];
  const now = new Date().toISOString();
  if (!id && method === "POST") {
    const name = str(body.name);
    if (!name || name.length > 60) return { ok: false, error: "vName" };
    if (!isPhone(body.phone)) return { ok: false, error: "vPhone" };
    if (list.length >= UD_MAX) return { ok: false, error: "vUdMax" };
    const u: RawUdhar = { _id: typeof body.id === "string" ? body.id : newObjectId(), name, phone: phoneOf(body.phone), lines: [], remindOn: null, isArchived: false, updatedAt: now };
    return { ok: true, book: withUdhar(l.book, u), body: { ...body, id: u._id }, data: { item: u }, title: name };
  }
  const u = list.find((x) => x._id === id);
  if (!u) return { ok: false, error: "vNotFound" };
  if (!action && method === "PATCH") {
    const name = body.name !== undefined ? str(body.name) : u.name;
    if (!name || name.length > 60) return { ok: false, error: "vName" };
    if (!isPhone(body.phone)) return { ok: false, error: "vPhone" };
    const next: RawUdhar = {
      ...u,
      name,
      phone: body.phone !== undefined ? phoneOf(body.phone) : u.phone,
      remindOn: body.remindOn !== undefined ? ((body.remindOn as string) || null) : u.remindOn,
      isArchived: body.isArchived !== undefined ? !!body.isArchived : u.isArchived,
      updatedAt: now,
    };
    return { ok: true, book: withUdhar(l.book, next), body, data: { item: next }, title: name };
  }
  if (!action && method === "DELETE") {
    // their wallet entries go with them
    const drop = l.entries.filter((e) => e.udhar?.personId === u._id).map((e) => e._id);
    return { ok: true, book: { ...l.book, udhar: list.filter((x) => x._id !== id) }, body: {}, title: u.name, dropEntryIds: drop };
  }
  if (action === "lines" && !sub && method === "POST") {
    const amount = paise(body.amount);
    if (!amount) return { ok: false, error: "vAmount" };
    if (body.type !== "gave" && body.type !== "got") return { ok: false, error: "vNotFound" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.date))) return { ok: false, error: "vNotFound" };
    const lineId = typeof body.id === "string" ? body.id : newObjectId();
    if (u.lines.some((x) => x._id === lineId)) return { ok: true, book: l.book, body, title: u.name };
    const walletId = typeof body.walletId === "string" && body.walletId ? body.walletId : null;
    const note = str(body.note) || null;
    let addEntry: RawEntry | undefined;
    if (walletId) {
      const w = l.book.wallets.find((x) => x._id === walletId);
      if (!w) return { ok: false, error: "vNotFound" };
      if (w.isArchived) return { ok: false, error: "vNotFound" };
      // money out of (gave) or into (got) the wallet: not spending or income
      addEntry = { _id: typeof body.entryId === "string" ? body.entryId : newObjectId(), type: body.type === "gave" ? "out" : "in", amountPaise: amount, date: String(body.date), walletId, toWalletId: null, categoryId: null, note: `Udhar · ${u.name}${note ? ` · ${note}` : ""}`, bill: null, source: null, udhar: { personId: u._id, lineId }, createdAt: now };
    }
    const line = { _id: lineId, type: body.type, amountPaise: amount, date: String(body.date), note, walletId, entryId: addEntry?._id ?? null, createdAt: now } as RawUdhar["lines"][number];
    const lines = [...u.lines, line];
    const next = { ...u, lines, remindOn: udharBalance({ lines }) === 0 ? null : u.remindOn, updatedAt: now };
    return { ok: true, book: withUdhar(l.book, next), body: { ...body, id: lineId, ...(addEntry ? { entryId: addEntry._id } : {}) }, title: u.name, amountPaise: amount, addEntry };
  }
  if (action === "lines" && sub && method === "DELETE") {
    if (!u.lines.some((x) => x._id === sub)) return { ok: false, error: "vNotFound" };
    const drop = l.entries.filter((e) => e.udhar?.lineId === sub).map((e) => e._id);
    return { ok: true, book: withUdhar(l.book, { ...u, lines: u.lines.filter((x) => x._id !== sub), updatedAt: now }), body: {}, title: u.name, dropEntryIds: drop };
  }
  return { ok: false, error: "vNotFound" };
}

/* ------------------------------------------------------------------ occasions (personal-occasions.service) */

const OC_KINDS = ["diwali", "navratri", "uttarayan", "wedding", "trip", "school", "other"];
const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function occasionFields(l: Local, body: Body, base?: RawOccasion): RawOccasion | MsgKey {
  const has = (k: string) => body[k] !== undefined;
  const name = has("name") ? str(body.name) : (base?.name ?? "");
  if (!name || name.length > 40) return "vName";
  const kind = (has("kind") ? body.kind : base?.kind) as RawOccasion["kind"];
  if (!OC_KINDS.includes(kind)) return "vNotFound";
  const from = has("from") ? body.from : base?.from;
  const to = has("to") ? body.to : base?.to;
  if (!isDay(from) || !isDay(to) || to < from || dayGap(from, to) > 92) return "vOcDates";
  const cf = has("compareFrom") ? ((body.compareFrom as string | null) ?? null) : (base?.compareFrom ?? null);
  const ct = has("compareTo") ? ((body.compareTo as string | null) ?? null) : (base?.compareTo ?? null);
  if (!!cf !== !!ct || (cf && ct && (!isDay(cf) || !isDay(ct) || ct < cf || dayGap(cf, ct) > 92))) return "vOcDates";
  const budgetPaise = has("budget") ? paise(body.budget) : base?.budgetPaise;
  if (!budgetPaise) return "vAmount";
  const categoryIds = has("categoryIds") ? [...new Set(body.categoryIds as string[])] : (base?.categoryIds ?? []);
  if (categoryIds.some((id) => !l.book.categories.some((k) => k._id === id && k.kind === "expense"))) return "vCategoryKind";
  return { _id: base?._id ?? (typeof body.id === "string" ? body.id : newObjectId()), name, kind, from, to, budgetPaise, categoryIds, compareFrom: cf, compareTo: ct };
}

function occasionRequest(l: Local, id: string | undefined, method: string, body: Body): Applied {
  const list = l.book.occasions ?? [];
  const put = (o: RawOccasion): BookData => ({ ...l.book, occasions: [...list.filter((x) => x._id !== o._id), o].sort((a, b) => b.from.localeCompare(a.from)) });
  if (!id && method === "POST") {
    if (list.length >= 50) return { ok: false, error: "vOcMax" };
    const o = occasionFields(l, body);
    return typeof o === "string" ? { ok: false, error: o } : { ok: true, book: put(o), body: { ...body, id: o._id }, data: { item: o }, title: o.name };
  }
  const o = list.find((x) => x._id === id);
  if (!o) return { ok: false, error: "vNotFound" };
  if (method === "PATCH") {
    const next = occasionFields(l, body, o);
    return typeof next === "string" ? { ok: false, error: next } : { ok: true, book: put(next), body, data: { item: next }, title: next.name };
  }
  if (method === "DELETE") return { ok: true, book: { ...l.book, occasions: list.filter((x) => x._id !== id) }, body: {}, title: o.name };
  return { ok: false, error: "vNotFound" };
}

/* ------------------------------------------------------------------ loans (personal-loans.service) */

function loanFields(l: Local, body: Body, base?: RawLoan): RawLoan | MsgKey {
  const has = (k: string) => body[k] !== undefined;
  const name = has("name") ? str(body.name) : (base?.name ?? "");
  if (!name || name.length > 40) return "vName";
  const kind = (has("kind") ? body.kind : base?.kind) as RawLoan["kind"];
  if (!LOAN_KINDS.includes(kind)) return "vNotFound";
  const leftPaise = has("left") ? paise(body.left) : base?.leftPaise;
  const emiPaise = has("emi") ? (body.emi === null ? null : paise(body.emi)) : base?.emiPaise;
  if (!leftPaise || emiPaise === undefined || emiPaise === 0) return "vAmount";
  const rate = (has("rate") ? body.rate : base?.rate) as number;
  const dueDay = (has("dueDay") ? body.dueDay : base?.dueDay) as number;
  const asOf = has("asOf") ? body.asOf : base?.asOf;
  if (typeof rate !== "number" || !(rate >= 0 && rate <= 100) || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 || !isDay(asOf)) return "vNotFound";
  if (!emiCovers(leftPaise, rate, emiPaise)) return "vEmiLow";
  const categoryId = has("categoryId") ? (body.categoryId as string) : (base?.categoryId ?? null);
  if (!categoryId || !l.book.categories.some((k) => k._id === categoryId && k.kind === "expense")) return "vCategory";
  const walletId = has("walletId") ? ((body.walletId as string | null) ?? null) : (base?.walletId ?? null);
  if (walletId && !l.book.wallets.some((w) => w._id === walletId)) return "vNotFound";
  return { _id: base?._id ?? (typeof body.id === "string" ? body.id : newObjectId()), name, kind, leftPaise, asOf, rate, emiPaise, dueDay, categoryId, walletId, paid: base?.paid ?? {}, extras: base?.extras ?? [] };
}

function loanRequest(l: Local, id: string | undefined, action: string | undefined, method: string, body: Body, today: string): Applied {
  const list = l.book.loans ?? [];
  const put = (x: RawLoan): BookData => ({ ...l.book, loans: list.some((y) => y._id === x._id) ? list.map((y) => (y._id === x._id ? x : y)) : [...list, x] });
  if (!id && method === "POST") {
    if (list.length >= 30) return { ok: false, error: "vLoanMax" };
    const x = loanFields(l, body);
    return typeof x === "string" ? { ok: false, error: x } : { ok: true, book: put(x), body: { ...body, id: x._id }, data: { item: x }, title: x.name };
  }
  const x = list.find((y) => y._id === id);
  if (!x) return { ok: false, error: "vNotFound" };
  if (!action && method === "PATCH") {
    const next = loanFields(l, body, x);
    return typeof next === "string" ? { ok: false, error: next } : { ok: true, book: put(next), body, data: { item: next }, title: next.name };
  }
  if (!action && method === "DELETE") return { ok: true, book: { ...l.book, loans: list.filter((y) => y._id !== id) }, body: {}, title: x.name };
  if ((action !== "pay" && action !== "extra") || method !== "POST") return { ok: false, error: "vNotFound" };

  const amount = paise(body.amount);
  if (!amount) return { ok: false, error: "vAmount" };
  const date = (body.date as string) || today;
  const month = String(body.month);
  if (action === "pay") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "vNotFound" };
    const before = x.paid[month];
    if (before && before.entryId !== body.entryId && l.entries.some((e) => e._id === before.entryId)) return { ok: false, error: "vHhPaid" };
  } else {
    if (typeof body.id === "string" && x.extras.some((y) => y._id === body.id)) return { ok: true, book: l.book, body, title: x.name };
    if (x.extras.length >= 200) return { ok: false, error: "vLoanMax" };
    if (!isDay(date) || date < x.asOf) return { ok: false, error: "vLoanDate" };
  }
  let addEntry: RawEntry | undefined;
  if (action === "pay" || body.record !== false) {
    if (!x.categoryId || !l.book.categories.some((k) => k._id === x.categoryId)) return { ok: false, error: "vCategory" };
    const walletId = (body.walletId as string) || x.walletId || l.book.wallets.find((w) => w.isDefault && !w.isArchived)?._id || l.book.wallets.find((w) => !w.isArchived)?._id;
    if (!walletId) return { ok: false, error: "vAddWallet" };
    addEntry = { _id: typeof body.entryId === "string" ? body.entryId : newObjectId(), type: "expense", amountPaise: amount, date, walletId, toWalletId: null, categoryId: x.categoryId, note: action === "pay" ? `${x.name} · ${month}` : x.name, bill: null, source: null, createdAt: new Date().toISOString() };
  }
  const entryId = addEntry?._id ?? null;
  if (action === "pay") return { ok: true, book: put({ ...x, paid: { ...x.paid, [month]: { entryId: entryId!, amountPaise: amount, date } } }), body: { ...body, date, entryId }, addEntry, title: x.name, amountPaise: amount };
  const extraId = typeof body.id === "string" ? body.id : newObjectId();
  return { ok: true, book: put({ ...x, extras: [...x.extras, { _id: extraId, amountPaise: amount, date, entryId }] }), body: { ...body, date, id: extraId, ...(entryId ? { entryId } : {}) }, addEntry, title: x.name, amountPaise: amount };
}

/**
 * Apply one Personal Hisab request (as the API takes it) to the device's copy of a book.
 * Entries go through ./store's own functions; this covers everything else in a book.
 */
export function applyRequest(l: Local, req: { path: string; method: string; body?: Body }, today: string, now = Date.now()): Applied {
  const body = req.body ?? {};
  const m = /^\/me\/personal\/([a-z]+)(?:\/([a-f0-9]{24}))?(?:\/([a-z]+))?(?:\/([a-f0-9]{24}))?$/.exec(req.path);
  if (!m) return { ok: false, error: "vNotFound" };
  const [, what, id, action, sub] = m;
  const method = req.method.toUpperCase();
  if (isJoined(l.book.family, l.book.user) && !joinedMay(method, what, id, action)) return { ok: false, error: "vFamilyOwner" };
  if (what === "wallets") return !id && method === "POST" ? walletCreate(l, body) : id && method === "PATCH" ? walletUpdate(l, id, body) : id && method === "DELETE" ? walletDelete(l, id) : { ok: false, error: "vNotFound" };
  if (what === "categories") return !id && method === "POST" ? categoryCreate(l, body) : id && method === "PATCH" ? categoryUpdate(l, id, body) : id && method === "DELETE" ? categoryDelete(l, id) : { ok: false, error: "vNotFound" };
  if (what === "settings" && method === "PATCH") return settingsUpdate(l, body);
  if (what === "household") return householdRequest(l, id, action, method, body, today);
  if (what === "udhar") return udharRequest(l, id, action, sub, method, body);
  if (what === "loans" && !sub) return loanRequest(l, id, action, method, body, today);
  if (what === "occasions" && !action) return occasionRequest(l, id, method, body);
  if (what === "reminders") {
    if (!id && method === "POST") {
      const r = reminderFields(l, body);
      return typeof r === "string" ? { ok: false, error: r } : { ok: true, book: withReminder(l.book, r), body: { ...body, id: r._id }, data: { reminder: r }, title: r.title };
    }
    const r = (l.book.reminderDocs ?? []).find((x) => x._id === id);
    if (!r) return { ok: false, error: "vNotFound" };
    if (!action && method === "PATCH") {
      const next = reminderFields(l, body, r);
      return typeof next === "string" ? { ok: false, error: next } : { ok: true, book: withReminder(l.book, next), body, title: next.title };
    }
    if (!action && method === "DELETE") return { ok: true, book: { ...l.book, reminderDocs: l.book.reminderDocs.filter((x) => x._id !== id) }, body: {}, title: r.title };
    if (action === "paid") return reminderPaid(l, r, body, today);
    if (action === "later") return reminderLater(l, r, body, now);
    if (action === "skip") return r.repeat === "once" || !r.isActive ? { ok: false, error: "vRemSkip" } : { ok: true, book: withReminder(l.book, advance(r)), body: {}, title: r.title };
  }
  return { ok: false, error: "vNotFound" };
}

/** Books: add, rename, delete — applied to the list (the copy of a new book is made by ./store). */
export function applyBookRequest(list: BookList, req: { path: string; method: string; body?: Body }): { ok: true; list: BookList; body: Body; id: string; title: string } | { ok: false; error: MsgKey } {
  const body = req.body ?? {};
  const id = /^\/me\/personal\/books\/([a-f0-9]{24})$/.exec(req.path)?.[1];
  const method = req.method.toUpperCase();
  const name = str(body.name);
  const nameTaken = (n: string, except?: string) => list.books.some((b) => b._id !== except && same(b.name, n));
  if (!id && method === "POST") {
    if (!name || name.length > 40) return { ok: false, error: "vBookName" };
    if (list.books.length >= list.max) return { ok: false, error: "vBookMax" };
    if (nameTaken(name)) return { ok: false, error: "vBookTaken" };
    const nid = typeof body.id === "string" ? body.id : newObjectId();
    return { ok: true, list: { ...list, books: [...list.books, { _id: nid, name, isMain: false }] }, body: { ...body, id: nid, name }, id: nid, title: name };
  }
  const book = list.books.find((b) => b._id === id);
  if (!id || !book) return { ok: false, error: "vNotFound" };
  if (book.mine === false) return { ok: false, error: "vFamilyOwner" };
  if (method === "PATCH") {
    if (!name || name.length > 40) return { ok: false, error: "vBookName" };
    if (nameTaken(name, id)) return { ok: false, error: "vBookTaken" };
    return { ok: true, list: { ...list, books: list.books.map((b) => (b._id === id ? { ...b, name } : b)) }, body: { name }, id, title: name };
  }
  if (method === "DELETE") {
    if (book.isMain) return { ok: false, error: "vBookMain" };
    if (str(body.confirmName).toLocaleLowerCase() !== book.name.trim().toLocaleLowerCase()) return { ok: false, error: "vBookConfirm" };
    const main = list.books.find((b) => b.isMain)!;
    return { ok: true, list: { ...list, activeId: list.activeId === id ? main._id : list.activeId, books: list.books.filter((b) => b._id !== id) }, body, id, title: book.name };
  }
  return { ok: false, error: "vNotFound" };
}
