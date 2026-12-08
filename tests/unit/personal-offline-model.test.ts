import { describe, expect, it } from "vitest";
import { checkEntry, netWorth, newObjectId, overview, passbook, rupeesToPaise, walletBalances, type BookData, type RawEntry } from "@/features/personal/offline/model";
import type { PCategory } from "@/features/personal/types";

/**
 * The home page and passbook sums done on the device must match the server's
 * (mandal-hisab-backend tests/integration/personal.test.ts and personal-passbook.test.ts).
 */

const cat = (id: string, kind: "expense" | "income", key: string, extra: Partial<PCategory> = {}): PCategory => ({ _id: id, kind, name: key, key, tone: "slate", icon: null, monthlyBudgetPaise: null, isArchived: false, ...extra });
const book = (extra: Partial<BookData> = {}): BookData => ({
  user: "u1",
  bookId: "u1",
  name: "Personal",
  isMain: true,
  person: "Saver",
  serverTime: null,
  wallets: [
    { _id: "cash", name: "Cash", key: "cash", kind: "cash", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 },
    { _id: "bank", name: "Bank", key: "bank", kind: "bank", isArchived: false, openingBalancePaise: 1000_00, balancePaise: 0, entryCount: 0 },
  ],
  categories: [cat("food", "expense", "food", { monthlyBudgetPaise: 500_00 }), cat("rent", "expense", "home"), cat("salary", "income", "salary"), cat("old", "expense", "old", { isArchived: true })],
  settings: { monthlyBudgetPaise: 30_000_00, budgetAlerts: true },
  reminders: { reminders: [], alerts: [] },
  reminderDocs: [],
  mandalSync: null,
  mandalNames: { org1: "Shree Ganesh Mandal" },
  ...extra,
});
let n = 0;
const e = (x: Partial<RawEntry>): RawEntry => ({ _id: `e${String(++n).padStart(3, "0")}`, type: "expense", amountPaise: 0, date: "2026-12-08", walletId: "cash", toWalletId: null, categoryId: null, note: null, bill: null, source: null, createdAt: `2026-12-08T10:00:${String(n % 60).padStart(2, "0")}.000Z`, ...x });

describe("Personal Hisab offline sums", () => {
  const entries = [
    e({ type: "income", amountPaise: 25_000_00, walletId: "bank", categoryId: "salary", date: "2026-12-01" }),
    e({ type: "transfer", amountPaise: 2_000_00, walletId: "bank", toWalletId: "cash", date: "2026-12-02" }),
    e({ type: "expense", amountPaise: 350_50, walletId: "cash", categoryId: "food", date: "2026-12-08", note: "Dinner" }),
    e({ type: "expense", amountPaise: 9_000_00, walletId: "bank", categoryId: "rent", date: "2026-11-05" }),
    // copied from a Mandal: money out that isn't spending
    e({ type: "out", amountPaise: 500_00, walletId: "cash", date: "2026-12-05", source: { organizationId: "org1", kind: "hapta_collection", part: "main" } }),
  ];

  it("wallet balances: opening + income − spending − sent + received", () => {
    const w = walletBalances(book(), entries);
    expect(w.find((x) => x._id === "bank")).toMatchObject({ balancePaise: 1000_00 + 25_000_00 - 2_000_00 - 9_000_00, entryCount: 3 });
    expect(w.find((x) => x._id === "cash")).toMatchObject({ balancePaise: 2_000_00 - 350_50 - 500_00, entryCount: 3 });
  });

  it("the home page for a month", () => {
    const o = overview(book(), entries, "2026-12-08");
    expect(o.month).toBe("2026-12");
    expect(o.monthTotals).toEqual({ incomePaise: 25_000_00, expensePaise: 350_50, netPaise: 25_000_00 - 350_50, previousExpensePaise: 9_000_00 });
    expect(o.todayTotals).toEqual({ incomePaise: 0, expensePaise: 350_50 });
    expect(o.totalBalancePaise).toBe(1000_00 + 25_000_00 - 9_000_00 - 350_50 - 500_00);
    expect(o.spending).toEqual([{ category: expect.objectContaining({ _id: "food" }), totalPaise: 350_50, count: 1 }]);
    expect(o.budgets).toEqual([{ category: expect.objectContaining({ _id: "food" }), budgetPaise: 500_00, spentPaise: 350_50 }]);
    expect(o.overallBudget).toEqual({ budgetPaise: 30_000_00, spentPaise: 350_50 });
    expect(o.days).toHaveLength(31);
    expect(o.days[7]).toEqual({ date: "2026-12-08", incomePaise: 0, expensePaise: 350_50 });
    expect(o.recent.map((r) => r.note)[0]).toBe("Dinner");
    expect(o.recent.find((r) => r.mandal)?.mandal).toEqual({ organizationId: "org1", name: "Shree Ganesh Mandal", kind: "hapta_collection", part: "main" });
    expect(o.categories.map((k) => k._id)).not.toContain("old");
    // another month
    const nov = overview(book(), entries, "2026-12-08", "2026-11");
    expect(nov.monthTotals.expensePaise).toBe(9_000_00);
    expect(nov.days).toHaveLength(30);
  });

  it("the passbook: all wallets together leaves out transfers; one wallet counts them", () => {
    const all = passbook(book(), entries, "2026-12-01", "2026-12-31");
    expect(all.openingPaise).toBe(1000_00 - 9_000_00);
    expect(all.rows.map((r) => r.type)).toEqual(["income", "out", "expense"]);
    expect(all.closingPaise).toBe(1000_00 - 9_000_00 + 25_000_00 - 500_00 - 350_50);
    expect(all.totalInPaise).toBe(25_000_00);
    expect(all.totalOutPaise).toBe(500_00 + 350_50);
    expect(all.spending).toEqual([{ category: expect.objectContaining({ _id: "food" }), totalPaise: 350_50 }]);

    const cash = passbook(book(), entries, "2026-12-01", "2026-12-31", "cash");
    expect(cash.openingPaise).toBe(0);
    expect(cash.rows.map((r) => [r.type, r.inPaise, r.outPaise, r.balancePaise])).toEqual([
      ["transfer", 2_000_00, 0, 2_000_00],
      ["out", 0, 500_00, 1_500_00],
      ["expense", 0, 350_50, 1_149_50],
    ]);
    expect(cash.wallet?._id).toBe("cash");
  });

  it("checks an entry the way the server does", () => {
    const b = book();
    const base = { type: "expense" as const, amount: "10", date: "2026-12-08", walletId: "cash", toWalletId: null, categoryId: "food" };
    expect(checkEntry(b, base)).toBeNull();
    expect(checkEntry(b, { ...base, walletId: "nope" })).toBe("vWallet");
    expect(checkEntry(b, { ...base, categoryId: "salary" })).toBe("vCategory");
    expect(checkEntry(b, { ...base, categoryId: null })).toBe("vCategory");
    expect(checkEntry(b, { ...base, type: "transfer", toWalletId: "cash" })).toBe("vWallets");
    expect(checkEntry(b, { ...base, type: "transfer", toWalletId: "bank", categoryId: null })).toBeNull();
    expect(checkEntry(b, { ...base, categoryId: "old" })).toBe("vHidden");
    // a hidden category can stay on an entry that already used it
    expect(checkEntry(b, { ...base, categoryId: "old" }, e({ categoryId: "old" }))).toBeNull();
    expect(checkEntry(b, { ...base, date: "2099-01-01" })).toBe("vFuture");
  });

  it("money and ids made on the device", () => {
    expect(rupeesToPaise("350.5")).toBe(35050);
    expect(rupeesToPaise("1,250.05")).toBe(125005);
    expect(rupeesToPaise("0.1")).toBe(10);
    expect(rupeesToPaise("40")).toBe(4000);
    const a = newObjectId();
    const b = newObjectId();
    expect(a).toMatch(/^[a-f0-9]{24}$/);
    expect(a).not.toBe(b);
    // ids grow with time, like the server's
    expect(parseInt(a.slice(0, 8), 16)).toBeCloseTo(Date.now() / 1000, -1);
  });
});

describe("What the person really owns", () => {
  const item = (currency: string, savingsPaise: number, upadPaise: number, payNowPaise: number) => ({ organizationId: currency + savingsPaise, name: "M", currency, savingsPaise, upadPaise, haptaDuePaise: payNowPaise, haptaDueMonths: 1, upadInterestDuePaise: 0, upadInstallmentDuePaise: 0, payNowPaise, nextHapta: null });
  it("adds Mandal savings and takes away upad and dues (INR Mandals only)", () => {
    const w = netWorth(100000, { at: "", items: [item("INR", 500000, 200000, 30000), item("INR", 10000, 0, 0), item("USD", 999999, 0, 0)] });
    expect(w).toMatchObject({ savingsPaise: 510000, owedPaise: 230000, netPaise: 380000 });
    expect(w.items).toHaveLength(2);
  });
  it("is the wallet total with no Mandals", () => {
    expect(netWorth(5000, null)).toMatchObject({ items: [], netPaise: 5000 });
  });
});
