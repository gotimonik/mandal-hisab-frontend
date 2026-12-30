import { describe, expect, it } from "vitest";
import { applyBookRequest, applyRequest, entriesCsv, entryList, newBookData, nextDue, reminderList, STARTER_CATEGORIES, STARTER_WALLETS, summary, type RawReminder } from "@/features/personal/offline/local";
import { occasionStatus, overview, udharBalance, udharTotals, type BookData, type RawEntry } from "@/features/personal/offline/model";
import type { PCategory } from "@/features/personal/types";

/**
 * Wallets, categories, budgets, reminders and books changed on the device the way the API
 * changes them (mandal-hisab-backend personal.service / personal-reminders.service / personal-books.service).
 */

const CASH = "ccccccccccccccccccccccc1";
const BANK = "ccccccccccccccccccccccc2";
const FOOD = "ddddddddddddddddddddddd1";
const RENT = "ddddddddddddddddddddddd2";
const SALARY = "ddddddddddddddddddddddd3";
const R = "ffffffffffffffffffffffff";
const cat = (id: string, kind: "expense" | "income", key: string, extra: Partial<PCategory> = {}): PCategory => ({ _id: id, kind, name: key, key, tone: "slate", icon: null, monthlyBudgetPaise: null, isArchived: false, ...extra });
const book = (extra: Partial<BookData> = {}): BookData => ({
  user: "u1",
  bookId: "u1",
  name: "Personal",
  isMain: true,
  person: "Saver",
  serverTime: null,
  wallets: [
    { _id: CASH, name: "Cash", key: "cash", kind: "cash", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 },
    { _id: BANK, name: "Bank", key: "bank", kind: "bank", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 },
  ],
  categories: [cat(FOOD, "expense", "food"), cat(RENT, "expense", "home"), cat(SALARY, "income", "salary")],
  settings: { monthlyBudgetPaise: null, budgetAlerts: true },
  reminders: { reminders: [], alerts: [] },
  reminderDocs: [],
  mandalSync: null,
  mandalNames: {},
  ...extra,
});
const e = (x: Partial<RawEntry>): RawEntry => ({ _id: Math.random().toString(16).slice(2).padEnd(24, "0").slice(0, 24), type: "expense", amountPaise: 1000, date: "2026-12-08", walletId: CASH, toWalletId: null, categoryId: FOOD, note: null, bill: null, source: null, createdAt: "2026-12-08T10:00:00.000Z", ...x });
const rem = (x: Partial<RawReminder> = {}): RawReminder => ({ _id: R, kind: "pay", title: "Rent", note: null, person: null, phone: null, amountPaise: 500000, categoryId: RENT, walletId: BANK, repeat: "monthly", dueDate: "2026-01-31", time: "10:00", anchorDay: 31, remindBeforeMinutes: 60, notifiedFor: null, isActive: true, lastPaidDate: null, ...x });
const ID = "a".repeat(24);
const ok = <T extends { ok: boolean }>(r: T) => {
  expect(r.ok).toBe(true);
  return r as Extract<T, { ok: true }>;
};

describe("wallets and categories offline", () => {
  it("adds a wallet with the id given, refuses a name already used", () => {
    const r = ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/wallets", method: "POST", body: { id: ID, name: "Paytm", kind: "upi", upiApp: "paytm", openingBalance: "250.50" } }, "2026-12-08"));
    expect(r.book.wallets.at(-1)).toMatchObject({ _id: ID, name: "Paytm", upiApp: "paytm", openingBalancePaise: 25050, key: null });
    expect(r.body.id).toBe(ID);
    expect(applyRequest({ book: r.book, entries: [] }, { path: "/me/personal/wallets", method: "POST", body: { name: " paytm " } }, "2026-12-08")).toEqual({ ok: false, error: "vNameTaken" });
  });

  it("a savings goal is kept on its wallet, changed, and taken off", () => {
    const r = ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/wallets", method: "POST", body: { id: ID, name: "Diwali", kind: "other", goal: { target: "20000", by: "2027-10-15" } } }, "2026-12-08"));
    expect(r.book.wallets.at(-1)?.goal).toEqual({ targetPaise: 2_000_000, by: "2027-10-15" });
    const p = ok(applyRequest({ book: r.book, entries: [] }, { path: `/me/personal/wallets/${ID}`, method: "PATCH", body: { goal: { target: "25000", by: null } } }, "2026-12-08"));
    expect(p.book.wallets.at(-1)?.goal).toEqual({ targetPaise: 2_500_000, by: null });
    expect(ok(applyRequest({ book: p.book, entries: [] }, { path: `/me/personal/wallets/${ID}`, method: "PATCH", body: { goal: null } }, "2026-12-08")).book.wallets.at(-1)?.goal).toBeNull();
    expect(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/wallets", method: "POST", body: { name: "Bad", goal: { target: "0" } } }, "2026-12-08")).toEqual({ ok: false, error: "vGoal" });
  });

  it("renaming drops the starter key; the last wallet can't be hidden; a used one is hidden, not deleted", () => {
    const r = ok(applyRequest({ book: book(), entries: [] }, { path: `/me/personal/wallets/${CASH}`, method: "PATCH", body: { name: "Pocket" } }, "2026-12-08"));
    expect(r.book.wallets[0]).toMatchObject({ name: "Pocket", key: null });
    const one = book({ wallets: [book().wallets[0]] });
    expect(applyRequest({ book: one, entries: [] }, { path: `/me/personal/wallets/${CASH}`, method: "PATCH", body: { isArchived: true } }, "2026-12-08")).toEqual({ ok: false, error: "vKeepOneWallet" });
    const used = ok(applyRequest({ book: book(), entries: [e({ walletId: BANK })] }, { path: `/me/personal/wallets/${BANK}`, method: "DELETE" }, "2026-12-08"));
    expect(used.book.wallets.find((w) => w._id === BANK)?.isArchived).toBe(true);
    const unused = ok(applyRequest({ book: book(), entries: [] }, { path: `/me/personal/wallets/${BANK}`, method: "DELETE" }, "2026-12-08"));
    expect(unused.book.wallets.map((w) => w._id)).toEqual([CASH]);
  });

  it("categories: budgets only for spending; a used one is hidden on delete", () => {
    const b = ok(applyRequest({ book: book(), entries: [] }, { path: `/me/personal/categories/${FOOD}`, method: "PATCH", body: { monthlyBudget: "3000" } }, "2026-12-08"));
    expect(b.book.categories[0].monthlyBudgetPaise).toBe(300000);
    expect(applyRequest({ book: book(), entries: [] }, { path: `/me/personal/categories/${SALARY}`, method: "PATCH", body: { monthlyBudget: "10" } }, "2026-12-08")).toEqual({ ok: false, error: "vBudgetIncome" });
    const c = ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/categories", method: "POST", body: { kind: "income", name: "Rent received", tone: "emerald", icon: "house", monthlyBudget: "99" } }, "2026-12-08"));
    expect(c.book.categories.at(-1)).toMatchObject({ kind: "income", name: "Rent received", monthlyBudgetPaise: null });
    expect(ok(applyRequest({ book: book(), entries: [e({})] }, { path: `/me/personal/categories/${FOOD}`, method: "DELETE" }, "2026-12-08")).book.categories[0].isArchived).toBe(true);
  });

  it("settings: overall budget, alerts and the default picks", () => {
    const r = ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { monthlyBudget: "20000", budgetAlerts: false, defaultWalletId: BANK, defaultExpenseCategoryId: RENT } }, "2026-12-08"));
    expect(r.book.settings).toEqual({ monthlyBudgetPaise: 2000000, budgetAlerts: false });
    expect(r.book.wallets.map((w) => w.isDefault)).toEqual([false, true]);
    expect(r.book.categories.find((k) => k._id === RENT)?.isDefault).toBe(true);
    expect(r.book.categories.find((k) => k._id === SALARY)?.isDefault).toBeFalsy();
    expect(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { defaultExpenseCategoryId: SALARY } }, "2026-12-08")).toEqual({ ok: false, error: "vCategoryKind" });
    const cleared = ok(applyRequest({ book: r.book, entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { defaultWalletId: null } }, "2026-12-08"));
    expect(cleared.book.wallets.every((w) => !w.isDefault)).toBe(true);
  });
});

describe("reminders offline", () => {
  it("monthly and yearly keep their day: 31 Jan → 28 Feb → 31 Mar", () => {
    expect(nextDue("2026-01-31", "monthly", 31)).toBe("2026-02-28");
    expect(nextDue("2026-02-28", "monthly", 31)).toBe("2026-03-31");
    expect(nextDue("2026-12-15", "monthly", 15)).toBe("2027-01-15");
    expect(nextDue("2028-02-29", "yearly", 29)).toBe("2029-02-28");
    expect(nextDue("2026-12-08", "weekly", 8)).toBe("2026-12-15");
  });

  it("status and order work out from the due moment in India time", () => {
    const b = book({ reminderDocs: [rem({ _id: "1".repeat(24), dueDate: "2026-12-20", time: "10:00" }), rem({ _id: "2".repeat(24), dueDate: "2026-12-08", time: "09:00" }), rem({ _id: "3".repeat(24), isActive: false }), rem({ _id: "4".repeat(24), dueDate: "2026-12-10" })] });
    // 8 Dec 2026, 10:00 India time = 04:30 UTC
    const list = reminderList(b, "2026-12-08", Date.UTC(2026, 11, 8, 4, 30));
    expect(list.reminders.map((r) => [r._id[0], r.status, r.daysLeft])).toEqual([
      ["2", "overdue", 0],
      ["4", "soon", 2],
      ["1", "later", 12],
      ["3", "done", -311],
    ]);
    expect(list.reminders[0].category?._id).toBe(RENT);
  });

  it("paid: records the entry and moves to the next month; once: finishes", () => {
    const b = book({ reminderDocs: [rem()] });
    const r = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/reminders/${R}/paid`, method: "POST", body: { record: true, amount: "5000", date: "2026-02-01", walletId: CASH } }, "2026-02-01"));
    expect(r.addEntry).toMatchObject({ type: "expense", amountPaise: 500000, walletId: CASH, categoryId: RENT, note: "Rent", date: "2026-02-01" });
    expect(r.body.entryId).toBe(r.addEntry!._id);
    expect(r.book.reminderDocs[0]).toMatchObject({ dueDate: "2026-02-28", lastPaidDate: "2026-02-01", isActive: true });
    const once = ok(applyRequest({ book: book({ reminderDocs: [rem({ repeat: "once" })] }), entries: [] }, { path: `/me/personal/reminders/${R}/paid`, method: "POST", body: { record: false } }, "2026-02-01"));
    expect(once.addEntry).toBeUndefined();
    expect(once.book.reminderDocs[0].isActive).toBe(false);
    expect(applyRequest({ book: once.book, entries: [] }, { path: `/me/personal/reminders/${R}/paid`, method: "POST", body: {} }, "2026-02-01")).toEqual({ ok: false, error: "vRemDone" });
  });

  it("partly received: the rest stays due on a new date", () => {
    const b = book({ reminderDocs: [rem({ kind: "receive", repeat: "once", categoryId: SALARY, person: "Ramesh", amountPaise: 500000 })] });
    const r = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/reminders/${R}/paid`, method: "POST", body: { record: true, partial: true, amount: "2000", walletId: CASH, nextDueDate: "2026-12-20" } }, "2026-12-08"));
    expect(r.addEntry).toMatchObject({ type: "income", amountPaise: 200000, note: "Rent · Ramesh" });
    expect(r.book.reminderDocs[0]).toMatchObject({ amountPaise: 300000, dueDate: "2026-12-20", anchorDay: 20, isActive: true });
  });

  it("later and skip follow the API's rules", () => {
    const b = book({ reminderDocs: [rem({ dueDate: "2026-12-08", anchorDay: 8 })] });
    const now = Date.UTC(2026, 11, 8, 4, 30);
    expect(applyRequest({ book: b, entries: [] }, { path: `/me/personal/reminders/${R}/later`, method: "POST", body: { dueDate: "2026-12-08", time: "09:00" } }, "2026-12-08", now)).toEqual({ ok: false, error: "vRemLater" });
    expect(applyRequest({ book: b, entries: [] }, { path: `/me/personal/reminders/${R}/later`, method: "POST", body: { dueDate: "2027-01-08" } }, "2026-12-08", now)).toEqual({ ok: false, error: "vRemLaterRepeat" });
    const later = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/reminders/${R}/later`, method: "POST", body: { dueDate: "2026-12-12" } }, "2026-12-08", now));
    // a repeating one keeps its day of the month
    expect(later.book.reminderDocs[0]).toMatchObject({ dueDate: "2026-12-12", anchorDay: 8 });
    const skip = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/reminders/${R}/skip`, method: "POST" }, "2026-12-08"));
    expect(skip.book.reminderDocs[0].dueDate).toBe("2027-01-08");
  });
});

describe("books offline", () => {
  const list = { activeId: "u1", max: 10, books: [{ _id: "u1", name: "Personal", isMain: true }] };
  it("add, rename, delete (only after typing the name; never the main book)", () => {
    const added = ok(applyBookRequest(list, { path: "/me/personal/books", method: "POST", body: { id: ID, name: "Shop" } }));
    expect(added.list.books.map((b) => b.name)).toEqual(["Personal", "Shop"]);
    expect(applyBookRequest(added.list, { path: "/me/personal/books", method: "POST", body: { name: "shop" } })).toEqual({ ok: false, error: "vBookTaken" });
    expect(ok(applyBookRequest(added.list, { path: `/me/personal/books/${ID}`, method: "PATCH", body: { name: "Office" } })).list.books[1].name).toBe("Office");
    expect(applyBookRequest(added.list, { path: `/me/personal/books/${ID}`, method: "DELETE", body: { confirmName: "nope" } })).toEqual({ ok: false, error: "vBookConfirm" });
    expect(applyBookRequest(added.list, { path: "/me/personal/books/u1", method: "DELETE", body: { confirmName: "Personal" } })).toEqual({ ok: false, error: "vNotFound" });
    const gone = ok(applyBookRequest({ ...added.list, activeId: ID }, { path: `/me/personal/books/${ID}`, method: "DELETE", body: { confirmName: "SHOP" } }));
    expect(gone.list).toEqual({ ...list, activeId: "u1" });
  });

  it("a new book comes with the starter wallets and categories, ids made here", () => {
    const { book: b, starter } = newBookData("u1", ID, "Shop", "Saver");
    expect(b.wallets.map((w) => w.key)).toEqual(STARTER_WALLETS.map((w) => w.key));
    expect(b.categories).toHaveLength(STARTER_CATEGORIES.length);
    expect(starter.wallets.cash).toBe(b.wallets[0]._id);
    expect(starter.categories.food).toBe(b.categories.find((k) => k.key === "food")!._id);
  });
});

describe("reports and lists offline", () => {
  const entries = [
    e({ _id: "1".repeat(24), amountPaise: 1000, date: "2026-11-02", note: "Chai" }),
    e({ _id: "2".repeat(24), amountPaise: 5000, date: "2026-12-01", categoryId: RENT, walletId: BANK }),
    e({ _id: "3".repeat(24), type: "income", amountPaise: 90000, date: "2026-12-05", categoryId: SALARY, walletId: BANK }),
    e({ _id: "4".repeat(24), type: "transfer", amountPaise: 700, date: "2026-12-06", walletId: BANK, toWalletId: CASH, categoryId: null }),
    e({ _id: "5".repeat(24), type: "out", amountPaise: 300, date: "2026-12-07", categoryId: null, source: { organizationId: "o", kind: "hapta_collection", part: "main" } }),
  ];
  it("summary by category and month", () => {
    const s = summary(book(), entries, "2026-11-01", "2026-12-31");
    expect(s.totals).toEqual({ incomePaise: 90000, expensePaise: 6000, netPaise: 84000 });
    expect(s.months).toEqual([
      { month: "2026-11", incomePaise: 0, expensePaise: 1000, netPaise: -1000 },
      { month: "2026-12", incomePaise: 90000, expensePaise: 5000, netPaise: 85000 },
    ]);
    expect(summary(book(), entries, "2026-11-01", "2026-12-31", { walletId: BANK }).totals.expensePaise).toBe(5000);
  });
  it("entry list: filters, a wallet includes money moved into it, search, Mandal entries, paging", () => {
    expect(entryList(book(), entries, {}).items.map((x) => x._id[0])).toEqual(["5", "4", "3", "2", "1"]);
    expect(entryList(book(), entries, { walletId: CASH }).items.map((x) => x._id[0])).toEqual(["5", "4", "1"]);
    expect(entryList(book(), entries, { q: "CHAI" }).total).toBe(1);
    expect(entryList(book(), entries, { type: "mandal" }).items.map((x) => x._id[0])).toEqual(["5"]);
    const l = entryList(book(), entries, { from: "2026-12-01" }, 2, 2);
    expect([l.total, l.items.map((x) => x._id[0])]).toEqual([4, ["3", "2"]]);
    expect(l.totals).toMatchObject({ incomePaise: 90000, expensePaise: 5000, transferPaise: 700, outPaise: 300 });
  });
  it("CSV made on the device", () => {
    const csv = entriesCsv(book(), entries, { q: "chai" }).split("\n");
    expect(csv[0]).toBe("Date,Type,Category,Wallet,To wallet,Note,Money in,Money out");
    expect(csv[1]).toBe("2026-11-02,expense,food,Cash,,Chai,,10.00");
  });
});

describe("household hisab offline (as personal-household.service)", () => {
  const H = "b".repeat(24);
  const add = { id: H, name: "Milk", kind: "milk", unit: "litre", pricing: "unit", qty: 1, rate: "64", cutPerLeave: "0", offDays: [], startDate: "2026-11-01", categoryId: FOOD };
  const withMilk = () => ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/household", method: "POST", body: add }, "2026-12-08")).book;

  it("adds an item, and checks its quantity and category", () => {
    const b = withMilk();
    expect(b.household).toEqual([expect.objectContaining({ _id: H, ratePaise: 6400, qty: 1, days: {}, paid: {}, cutPerLeavePaise: 0 })]);
    expect(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/household", method: "POST", body: { ...add, qty: 0.333 } }, "2026-12-08")).toEqual({ ok: false, error: "vHhQty" });
    expect(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/household", method: "POST", body: { ...add, categoryId: SALARY } }, "2026-12-08")).toEqual({ ok: false, error: "vCategoryKind" });
  });

  it("marks days and back to usual; pays a month as one spending entry, once", () => {
    let b = withMilk();
    b = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/household/${H}/days`, method: "POST", body: { dates: ["2026-11-03", "2026-11-04"], qty: 0 } }, "2026-12-08")).book;
    b = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/household/${H}/days`, method: "POST", body: { dates: ["2026-11-04"], qty: null } }, "2026-12-08")).book;
    expect(b.household![0].days).toEqual({ "2026-11-03": 0 });
    const paid = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/household/${H}/pay`, method: "POST", body: { month: "2026-11" } }, "2026-12-08"));
    // 29 litres × ₹64
    expect(paid.addEntry).toMatchObject({ type: "expense", amountPaise: 185600, categoryId: FOOD, walletId: CASH, date: "2026-12-08", note: "Milk · 2026-11" });
    expect(paid.body.entryId).toBe(paid.addEntry!._id);
    expect(paid.book.household![0].paid["2026-11"]).toEqual({ entryId: paid.addEntry!._id, amountPaise: 185600, date: "2026-12-08" });
    // again while the entry is there: refused; the entry deleted: can be paid again
    expect(applyRequest({ book: paid.book, entries: [paid.addEntry!] }, { path: `/me/personal/household/${H}/pay`, method: "POST", body: { month: "2026-11" } }, "2026-12-08")).toEqual({ ok: false, error: "vHhPaid" });
    expect(applyRequest({ book: paid.book, entries: [] }, { path: `/me/personal/household/${H}/pay`, method: "POST", body: { month: "2026-11", amount: "1800" } }, "2026-12-08").ok).toBe(true);
  });

  it("edits, stops and removes", () => {
    const b = ok(applyRequest({ book: withMilk(), entries: [] }, { path: `/me/personal/household/${H}`, method: "PATCH", body: { rate: "66", isArchived: true } }, "2026-12-08")).book;
    expect(b.household![0]).toMatchObject({ ratePaise: 6600, isArchived: true, name: "Milk" });
    expect(ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/household/${H}`, method: "DELETE" }, "2026-12-08")).book.household).toEqual([]);
  });
});

describe("udhar offline (as personal-udhar.service)", () => {
  const P = "c".repeat(24);
  const L = "d".repeat(24);
  const run = (b: ReturnType<typeof book>, path: string, method: string, body?: Record<string, unknown>) => applyRequest({ book: b, entries: [] }, { path, method, body }, "2026-12-09");

  it("adds a person, gives and gets; settling clears the ask-on day", () => {
    let b = ok(run(book(), "/me/personal/udhar", "POST", { id: P, name: "Ramesh bhai", phone: "98250 12345" })).book;
    expect(run(b, "/me/personal/udhar", "POST", { name: "X", phone: "abc" })).toEqual({ ok: false, error: "vPhone" });
    b = ok(run(b, `/me/personal/udhar/${P}/lines`, "POST", { id: L, type: "gave", amount: "3000", date: "2026-12-01" })).book;
    // the same line twice: once
    b = ok(run(b, `/me/personal/udhar/${P}/lines`, "POST", { id: L, type: "gave", amount: "3000", date: "2026-12-01" })).book;
    b = ok(run(b, `/me/personal/udhar/${P}`, "PATCH", { remindOn: "2026-12-20" })).book;
    expect(udharTotals(b.udhar)).toEqual({ getPaise: 300000, givePaise: 0, netPaise: 300000 });
    b = ok(run(b, `/me/personal/udhar/${P}/lines`, "POST", { type: "got", amount: "3000", date: "2026-12-09" })).book;
    expect(b.udhar![0]).toMatchObject({ remindOn: null });
    expect(udharBalance(b.udhar![0])).toBe(0);
    b = ok(run(b, `/me/personal/udhar/${P}/lines/${L}`, "DELETE")).book;
    expect(udharTotals(b.udhar)).toEqual({ getPaise: 0, givePaise: 300000, netPaise: -300000 });
    expect(ok(run(b, `/me/personal/udhar/${P}`, "DELETE")).book.udhar).toEqual([]);
  });
});

describe("occasion budgets and the evening reminder offline", () => {
  const O = "e".repeat(24);
  const ex = (date: string, amount: number, categoryId = FOOD): RawEntry => ({ _id: newId(), type: "expense", amountPaise: amount, date, walletId: CASH, toWalletId: null, categoryId, note: null, bill: null, source: null, createdAt: `${date}T10:00:00.000Z` });
  let n = 0;
  function newId() {
    n++;
    return n.toString(16).padStart(24, "a");
  }

  it("plans an occasion and adds up its spending against last time, by the same day too", () => {
    const b = ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/occasions", method: "POST", body: { id: O, name: "Diwali", kind: "diwali", from: "2026-11-01", to: "2026-11-10", budget: "1000", categoryIds: [FOOD], compareFrom: "2025-10-15", compareTo: "2025-10-24" } }, "2026-11-03")).book;
    const o = b.occasions![0];
    const entries = [ex("2026-11-01", 30000), ex("2026-11-03", 20000), ex("2026-11-02", 99999, "ddddddddddddddddddddddd2"), ex("2025-10-15", 10000), ex("2025-10-18", 50000), ex("2025-10-24", 5000)];
    expect(occasionStatus(o, entries, "2026-11-03")).toMatchObject({ state: "on", spentPaise: 50000, leftPaise: 50000, lastPaise: 65000, lastByNowPaise: 10000 });
    expect(occasionStatus(o, entries, "2026-10-25")).toMatchObject({ state: "upcoming", daysToGo: 7 });
    // no days of its own: a year before
    expect(occasionStatus({ ...o, compareFrom: null, compareTo: null, categoryIds: [] }, entries, "2026-12-01")).toMatchObject({ state: "done", compareFrom: "2025-11-01", compareTo: "2025-11-10", lastPaise: 0, spentPaise: 149999 });
    expect(applyRequest({ book: b, entries: [] }, { path: `/me/personal/occasions/${O}`, method: "PATCH", body: { to: "2026-10-01" } }, "2026-11-03")).toEqual({ ok: false, error: "vOcDates" });
    expect(ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/occasions/${O}`, method: "DELETE" }, "2026-11-03")).book.occasions).toEqual([]);
  });

  it("sets the evening reminder in the main book only", () => {
    expect(ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { nudgeTime: "20:30" } }, "2026-12-09")).book.settings.nudgeTime).toBe("20:30");
    expect(applyRequest({ book: book({ isMain: false }), entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { nudgeTime: "20:30" } }, "2026-12-09")).toEqual({ ok: false, error: "vNudgeMain" });
    const weekly = { path: "/me/personal/settings", method: "PATCH", body: { weekly: true } };
    expect(ok(applyRequest({ book: book(), entries: [] }, weekly, "2026-12-09")).book.settings.weekly).toBe(true);
    expect(applyRequest({ book: book({ isMain: false }), entries: [] }, weekly, "2026-12-09")).toEqual({ ok: false, error: "vWeeklyMain" });
  });
});

describe("udhar from a wallet offline", () => {
  const P = "f".repeat(24);
  const L = "a1".repeat(12);
  const E = "b1".repeat(12);
  it("gave from Cash makes a money-out entry for Cash; removing the line or the person takes it away", () => {
    let b = ok(applyRequest({ book: book(), entries: [] }, { path: "/me/personal/udhar", method: "POST", body: { id: P, name: "Suresh" } }, "2026-12-17")).book;
    const r = ok(applyRequest({ book: b, entries: [] }, { path: `/me/personal/udhar/${P}/lines`, method: "POST", body: { id: L, entryId: E, type: "gave", amount: "5000", date: "2026-12-17", walletId: CASH, note: "Hospital" } }, "2026-12-17"));
    expect(r.addEntry).toMatchObject({ _id: E, type: "out", amountPaise: 500000, walletId: CASH, categoryId: null, note: "Udhar · Suresh · Hospital", udhar: { personId: P, lineId: L } });
    expect(r.book.udhar![0].lines[0]).toMatchObject({ walletId: CASH, entryId: E });
    b = r.book;
    const entries = [r.addEntry!];
    // the month's spending doesn't count it, the wallet balance does
    const o = overview(b, entries, "2026-12-17");
    expect(o.monthTotals).toMatchObject({ expensePaise: 0, incomePaise: 0 });
    expect(o.wallets.find((w) => w._id === CASH)!.balancePaise).toBe(book().wallets.find((w) => w._id === CASH)!.balancePaise - 500000);
    // no wallet: only noted
    expect(ok(applyRequest({ book: b, entries }, { path: `/me/personal/udhar/${P}/lines`, method: "POST", body: { type: "got", amount: "10", date: "2026-12-17" } }, "2026-12-17")).addEntry).toBeUndefined();
    expect(ok(applyRequest({ book: b, entries }, { path: `/me/personal/udhar/${P}/lines/${L}`, method: "DELETE" }, "2026-12-17")).dropEntryIds).toEqual([E]);
    expect(ok(applyRequest({ book: b, entries }, { path: `/me/personal/udhar/${P}`, method: "DELETE" }, "2026-12-17")).dropEntryIds).toEqual([E]);
  });
});
