import { describe, expect, it } from "vitest";
import type { BookData, RawEntry } from "@/features/personal/offline/model";
import { lastSalary, nextSalary, openingFor, spendPlan } from "@/features/personal/offline/spend-plan";
import { applyRequest } from "@/features/personal/offline/local";

const TODAY = "2026-12-22";
const wallet = (id: string, rupees: number, over = {}) => ({ _id: id, name: id, key: null, kind: "cash", upiApp: null, isArchived: false, openingBalancePaise: rupees * 100, balancePaise: 0, entryCount: 0, ...over });
const book = (over: object = {}): BookData => ({ user: "u", isMain: true, wallets: [wallet("cash", 10_000)], categories: [], settings: { monthlyBudgetPaise: null, budgetAlerts: true, salaryDay: 1 }, reminderDocs: [], household: [], udhar: [], mandals: null, ...over }) as unknown as BookData;
let n = 0;
const entry = (rupees: number, over = {}) => ({ _id: `e${n++}`, type: "expense", amountPaise: rupees * 100, date: TODAY, walletId: "cash", toWalletId: null, categoryId: null, note: null, bill: null, source: null, createdAt: "", ...over }) as unknown as RawEntry;
const bill = (title: string, rupees: number | null, dueDate: string, over = {}) => ({ _id: title, kind: "pay", title, amountPaise: rupees === null ? null : rupees * 100, repeat: "once", dueDate, anchorDay: Number(dueDate.slice(8)), isActive: true, lastPaidDate: null, categoryId: null, ...over });
const mandal = (over = {}) => ({ at: "", items: [{ organizationId: "m", name: "Shree", currency: "INR", savingsPaise: 0, upadPaise: 0, haptaDuePaise: 0, haptaDueMonths: 0, upadInterestDuePaise: 0, upadInstallmentDuePaise: 0, payNowPaise: 0, nextHapta: null, nextUpad: null, ...over }] });

describe("the salary's day", () => {
  it("is after today, and the month's last day when the month is short", () => {
    expect(nextSalary("2026-12-22", 1)).toBe("2027-01-01");
    expect(nextSalary("2026-12-22", 25)).toBe("2026-12-25");
    expect(nextSalary("2026-12-22", 22)).toBe("2027-01-22");
    expect(nextSalary("2027-01-31", 31)).toBe("2027-02-28");
    expect(nextSalary("2026-12-22", 0)).toBe("2027-01-01");
    expect(lastSalary("2026-12-22", 25)).toBe("2026-11-25");
    expect(lastSalary("2026-12-22", 22)).toBe("2026-12-22");
  });
});

describe("you can spend today", () => {
  it("is off until the day is set, and in a family book", () => {
    expect(spendPlan(book({ settings: { salaryDay: null } }), [], TODAY)).toBeNull();
    expect(spendPlan(book({ settings: {} }), [], TODAY)).toBeNull();
    expect(spendPlan(book({ family: { ownerId: "u" } }), [], TODAY)).toBeNull();
  });

  it("shares what is left over the days until the salary", () => {
    // ₹10,000 for 22–31 December: 10 days
    expect(spendPlan(book(), [], TODAY)).toMatchObject({ days: 10, allowancePaise: 100_000, leftPaise: 100_000, tomorrowPaise: 100_000, short: null });
  });

  it("today's spending comes off today; going over makes tomorrow smaller", () => {
    expect(spendPlan(book(), [entry(400)], TODAY)).toMatchObject({ allowancePaise: 100_000, leftPaise: 60_000, tomorrowPaise: 100_000 });
    // ₹1,900 spent: ₹8,100 left for 9 days
    expect(spendPlan(book(), [entry(1900)], TODAY)).toMatchObject({ leftPaise: -90_000, tomorrowPaise: 90_000 });
  });

  it("keeps aside bills before the salary, not those after it", () => {
    const p = spendPlan(book({ reminderDocs: [bill("Rent", 4000, "2026-12-28"), bill("Later", 999, "2027-01-01"), bill("Light", null, "2026-12-30"), bill("Old", 500, "2026-12-20"), bill("Income", 700, "2026-12-25", { kind: "receive" }), bill("Off", 1, "2026-12-25", { isActive: false }), bill("Tiffin", 100, "2026-12-01", { repeat: "weekly" })] }), [], TODAY)!;
    // the tiffin: due today (22nd) and on the 29th — the weeks missed before aren't piled up
    expect(p.kept.map((k) => [k.title, k.date, k.late, k.paise / 100])).toEqual([["Old", TODAY, true, 500], ["Tiffin", TODAY, false, 100], ["Rent", "2026-12-28", false, 4000], ["Tiffin", "2026-12-29", false, 100]]);
    expect(p.unknown).toEqual(["Light"]);
    expect(p.allowancePaise).toBe(53_000);
  });

  it("a bill paid today doesn't use up the day", () => {
    const before = spendPlan(book({ reminderDocs: [bill("Rent", 4000, "2026-12-28")] }), [], TODAY)!;
    const after = spendPlan(book({ reminderDocs: [bill("Rent", 4000, "2026-12-28", { isActive: false, lastPaidDate: TODAY })] }), [entry(4000, { note: "Rent" })], TODAY)!;
    expect(after.leftPaise).toBe(before.leftPaise);
    expect(after.spentPaise).toBe(0);
  });

  it("knows the Mandal's hapta and upad, and doesn't count a reminder for the same hapta again", () => {
    const m = mandal({ haptaDuePaise: 50_000, nextHapta: { dueDate: "2026-12-30", amountPaise: 50_000 }, nextUpad: { dueDate: "2027-01-10", amountPaise: 20_000 }, upadInterestDuePaise: 10_000 });
    const b = { mandals: m, categories: [{ _id: "sav", key: "savings", kind: "expense" }], reminderDocs: [bill("Hapta", 500, "2026-12-30", { categoryId: "sav" }), bill("FD", 700, "2026-12-30", { categoryId: "sav" })] };
    expect(spendPlan(book(b), [], TODAY)!.kept.map((k) => [k.kind, k.paise / 100])).toEqual([["hapta", 500], ["upad", 100], ["hapta", 500], ["bill", 700]]);
    // salary on the 15th: next month's upad is before it
    expect(spendPlan(book({ ...b, settings: { salaryDay: 15 } }), [], TODAY)!.keptPaise).toBe(200_000);
    expect(spendPlan(book({ ...b, isMain: false }), [], TODAY)!.kept).toHaveLength(2);
  });

  it("milk and maid: last month's if unpaid, this month's when due before the salary", () => {
    const h = { _id: "h", name: "Maid", isArchived: false, pricing: "month", qty: 1, ratePaise: 200_000, cutPerLeavePaise: 0, offDays: [], startDate: "2026-01-01", days: {}, paid: { "2026-10": { entryId: "x" } } };
    expect(spendPlan(book({ household: [h] }), [], TODAY)!.keptPaise).toBe(200_000);
    expect(spendPlan(book({ household: [h], settings: { salaryDay: 7 } }), [], TODAY)!.keptPaise).toBe(400_000);
    const paid = { ...h, paid: { "2026-11": { entryId: "m" } } };
    expect(spendPlan(book({ household: [paid] }), [entry(2000, { _id: "m", date: "2026-12-02" })], TODAY)!.keptPaise).toBe(0);
  });

  it("goals get their month's share once, and give way to bills", () => {
    const goal = wallet("trip", 0, { goal: { targetPaise: 600_000, by: "2027-02-22" } }); // 2 months: ₹3,000 a month
    const w = [wallet("cash", 10_000), goal];
    expect(spendPlan(book({ wallets: w }), [], TODAY)).toMatchObject({ havePaise: 1_000_000, goalsPaise: 300_000, allowancePaise: 70_000 });
    // moving it doesn't change what can be spent
    const moved = spendPlan(book({ wallets: w }), [entry(3000, { type: "transfer", toWalletId: "trip" })], TODAY)!;
    expect(moved).toMatchObject({ havePaise: 700_000, goalsPaise: 0, allowancePaise: 70_000 });
    const tight = spendPlan(book({ wallets: w, reminderDocs: [bill("Rent", 9500, "2026-12-28")] }), [], TODAY)!;
    expect(tight).toMatchObject({ goalsPaise: 50_000, leftPaise: 0, short: null });
  });

  it("says which payment the money doesn't reach, and by how much", () => {
    const p = spendPlan(book({ reminderDocs: [bill("Rent", 9000, "2026-12-28"), bill("Fees", 3300, "2026-12-30")] }), [], TODAY)!;
    expect(p.short).toEqual({ title: "Fees", date: "2026-12-30", paise: 230_000 });
    expect(p).toMatchObject({ leftPaise: 0, tomorrowPaise: 0, freePaise: 0 });
  });

  it("asks about a salary that isn't noted", () => {
    const on = { settings: { salaryDay: 20 } };
    expect(spendPlan(book(on), [], TODAY)!.salaryMissing).toBe(true);
    expect(spendPlan(book(on), [entry(30_000, { type: "income", date: "2026-12-19" })], TODAY)!.salaryMissing).toBe(false);
    expect(spendPlan(book(), [], TODAY)!.salaryMissing).toBe(false); // 21 days ago
    expect(spendPlan(book({ settings: { salaryDay: 0 } }), [], "2027-01-02")!.salaryMissing).toBe(false);
  });

  it("corrects a wallet to what is really in it, below zero at the start if need be", () => {
    const id = "c".repeat(24);
    const b = book({ wallets: [wallet(id, 0)] });
    const rows = [entry(500, { type: "income", walletId: id })];
    const opening = openingFor({ openingBalancePaise: 0, balancePaise: 50_000 }, 20_000);
    expect(opening).toBe(-30_000);
    const r = applyRequest({ book: b, entries: rows }, { path: `/me/personal/wallets/${id}`, method: "PATCH", body: { openingPaise: opening } }, TODAY);
    expect(r.ok && spendPlan(r.book, rows, TODAY)!.havePaise).toBe(20_000);
    expect(applyRequest({ book: b, entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { salaryDay: 32 } }, TODAY).ok).toBe(false);
  });
});
