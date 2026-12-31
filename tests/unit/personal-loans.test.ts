import { describe, expect, it } from "vitest";
import type { BookData, RawEntry } from "@/features/personal/offline/model";
import { emiCovers, firstDue, loanPayments, loanStatus, rateFor, whatIf, type RawLoan } from "@/features/personal/offline/loans";
import { applyRequest } from "@/features/personal/offline/local";
import { spendPlan } from "@/features/personal/offline/spend-plan";
import { planLocalReminders, type LocalWords } from "@/features/personal/local-reminders";

const loan = (over: Partial<RawLoan> = {}): RawLoan => ({ _id: "a".repeat(24), name: "Bike", kind: "vehicle", leftPaise: 12_000_00, asOf: "2026-11-20", rate: 12, emiPaise: 1_000_00, dueDay: 5, categoryId: "c".repeat(24), walletId: null, paid: {}, extras: [], ...over });
const none = new Set<string>();

describe("loans", () => {
  it("the EMI's day, in short months too", () => {
    expect(firstDue("2026-11-20", 5)).toBe("2026-12-05");
    expect(firstDue("2026-11-05", 5)).toBe("2026-12-05");
    expect(firstDue("2027-01-31", 31)).toBe("2027-02-28");
  });

  it("goes down by each EMI on its day, less the interest", () => {
    expect(loanStatus(loan(), none, "2026-12-04")).toMatchObject({ leftPaise: 12_000_00, next: { date: "2026-12-05", paise: 1_000_00 }, toNote: null });
    // 5 December: ₹120 interest, ₹880 off
    expect(loanStatus(loan(), none, "2026-12-06")).toMatchObject({ leftPaise: 11_120_00, next: { date: "2027-01-05", paise: 1_000_00 }, toNote: { month: "2026-12", date: "2026-12-05", paise: 1_000_00 } });
    // on the day itself it is still to pay
    expect(loanStatus(loan(), none, "2026-12-05")).toMatchObject({ leftPaise: 12_000_00, next: { date: "2026-12-05" }, toNote: { date: "2026-12-05" } });
  });

  it("noted on its day: the next one is a month on; the entry deleted: not noted", () => {
    const paid = { "2026-12": { entryId: "e", amountPaise: 1, date: "2026-12-05" } };
    expect(loanStatus(loan({ paid }), new Set(["e"]), "2026-12-05")).toMatchObject({ leftPaise: 11_120_00, toNote: null, next: { date: "2027-01-05" } });
    expect(loanStatus(loan({ paid }), none, "2026-12-05").toNote).not.toBeNull();
  });

  it("knows when it ends, and the last EMI is only what is left", () => {
    const free = loan({ rate: 0, leftPaise: 2_500_00 });
    expect(loanStatus(free, none, "2026-12-01")).toMatchObject({ emisLeft: 3, ends: "2027-02-05", interestPaise: 0 });
    expect(loanStatus(free, none, "2027-02-01").next).toEqual({ date: "2027-02-05", paise: 500_00 });
    expect(loanStatus(free, none, "2027-02-06")).toMatchObject({ done: true, leftPaise: 0, next: null, ends: null });
    // ₹5,00,000 at 8.5%, ₹10,258 a month: five years (the usual EMI formula)
    expect(loanStatus(loan({ leftPaise: 5_00_000_00, rate: 8.5, emiPaise: 10_258_27 }), none, "2026-11-21")).toMatchObject({ emisLeft: 60, ends: "2031-11-05" });
  });

  it("extra payments come straight off, unless their entry was deleted or they are still to come", () => {
    const extras = [{ _id: "x", amountPaise: 2_000_00, date: "2026-12-01", entryId: "e" }, { _id: "y", amountPaise: 1_000_00, date: "2026-12-10", entryId: null }];
    expect(loanStatus(loan({ extras }), new Set(["e"]), "2026-12-02").leftPaise).toBe(10_000_00);
    expect(loanStatus(loan({ extras }), none, "2026-12-02").leftPaise).toBe(12_000_00);
    // 10,000 + 100 − 1,000 = 9,100, less 1,000
    expect(loanStatus(loan({ extras }), new Set(["e"]), "2026-12-12").leftPaise).toBe(8_100_00);
    expect(loanStatus(loan({ extras: [{ _id: "z", amountPaise: 99_000_00, date: "2026-12-01", entryId: null }] }), none, "2026-12-02").done).toBe(true);
  });

  it("interest only: it stays as it is until something extra is paid", () => {
    const gold = loan({ emiPaise: null });
    expect(loanStatus(gold, none, "2027-03-06")).toMatchObject({ leftPaise: 12_000_00, next: { paise: 120_00 }, ends: null, emisLeft: null, interestPaise: null });
    expect(whatIf(gold, 12_000_00, { monthly: 100_00 })).toBeNull();
  });

  it("paying more ends it sooner and saves interest", () => {
    const l = loan({ leftPaise: 5_00_000_00, rate: 8.5, emiPaise: 10_258_27 });
    const m = whatIf(l, l.leftPaise, { monthly: 1_000_00 })!;
    expect(m.monthsSooner).toBe(6); // 53.5 EMIs by the formula, so 54 instead of 60
    expect(m.savedPaise).toBeGreaterThan(12_000_00);
    expect(m.savedPaise).toBeLessThan(15_000_00);
    expect(whatIf(l, l.leftPaise, { once: 1_00_000_00 })!.monthsSooner).toBeGreaterThan(12);
    expect(whatIf(l, l.leftPaise, { once: 9_99_999_00 })!.monthsSooner).toBe(60);
  });

  it("finds the interest from the EMIs left", () => {
    expect(rateFor(5_00_000_00, 10_258_27, 60)).toBeCloseTo(8.5, 1);
    expect(rateFor(12_000_00, 1_000_00, 12)).toBe(0);
    expect(rateFor(12_000_00, 1_000_00, 11)).toBeNull();
    expect(emiCovers(12_000_00, 12, 120_00)).toBe(false);
    expect(emiCovers(12_000_00, 12, 120_01)).toBe(true);
  });

  it("EMIs entered as left come out as that many", () => {
    for (const [left, emi, n] of [[5_00_000_00, 10_258_00, 60], [40_00_000_00, 34_713_00, 240], [80_000_00, 2_700_00, 36], [1_20_000_00, 10_000_00, 12]]) {
      expect(loanStatus(loan({ leftPaise: left, emiPaise: emi, rate: rateFor(left, emi, n)! }), none, "2026-11-21").emisLeft).toBe(n);
    }
  });

  it("is kept aside before the salary, once, also when a reminder has the same EMI", () => {
    const today = "2026-12-22";
    expect(loanPayments([loan()], none, today, "2027-01-07").map((p) => p.date)).toEqual([today, "2027-01-05"]); // December's isn't noted yet
    const cat = "c".repeat(24);
    const book = { user: "u", isMain: true, wallets: [{ _id: "w", openingBalancePaise: 10_000_00, isArchived: false }], categories: [{ _id: cat, key: "loan", kind: "expense" }], settings: { salaryDay: 7 }, loans: [loan({ paid: { "2026-12": { entryId: "e", amountPaise: 1_000_00, date: today } } })], reminderDocs: [{ _id: "r", kind: "pay", title: "Bike EMI", amountPaise: 1_000_00, categoryId: cat, isActive: true, repeat: "monthly", dueDate: "2027-01-05", anchorDay: 5, time: "09:00", remindBeforeMinutes: 0, lastPaidDate: null, notifiedFor: null }] } as unknown as BookData;
    const e = { _id: "e", type: "expense", amountPaise: 1_000_00, date: today, walletId: "w", source: null, note: "Bike · 2026-12", createdAt: "" } as unknown as RawEntry;
    const p = spendPlan(book, [e], today)!;
    expect(p.kept.map((k) => [k.kind, k.date, k.paise])).toEqual([["loan", "2027-01-05", 1_000_00]]);
    expect(p.spentPaise).toBe(0); // an EMI doesn't use up the day
    // the phone rings the day before, unless there is a reminder for it
    const words = { payTitle: (x: string) => x, due: () => "", emiTitle: (a: string) => `EMI ${a}`, emiBody: (n: string) => n } as unknown as LocalWords;
    const now = Date.parse("2026-12-22T10:00:00+05:30");
    expect(planLocalReminders(book, [e], words, now).map((x) => x.title)).toEqual(["Bike EMI"]);
    expect(planLocalReminders({ ...book, reminderDocs: [] }, [e], words, now)).toEqual([expect.objectContaining({ title: "EMI ₹1,000", at: Date.parse("2027-01-04T10:00:00+05:30"), link: "/personal/loans" })]);
  });

  it("is added, paid and changed on the phone as the API does it", () => {
    const cat = "c".repeat(24);
    const book = { user: "u", bookId: "b", categories: [{ _id: cat, kind: "expense" }], wallets: [{ _id: "w", isArchived: false }], settings: {}, loans: [] } as unknown as BookData;
    const add = (b: object) => applyRequest({ book, entries: [] }, { path: "/me/personal/loans", method: "POST", body: { name: "Home", kind: "home", left: "500000", asOf: "2026-12-22", rate: 8.5, emi: "12000", dueDay: 5, categoryId: cat, ...b } }, "2026-12-22");
    expect(add({ emi: "3000" })).toEqual({ ok: false, error: "vEmiLow" });
    expect(add({ categoryId: "zzz" })).toEqual({ ok: false, error: "vCategory" });
    const a = add({});
    if (!a.ok) throw new Error(a.error);
    const id = a.book.loans![0]._id;
    expect(a.body.id).toBe(id);
    const pay = applyRequest({ book: a.book, entries: [] }, { path: `/me/personal/loans/${id}/pay`, method: "POST", body: { month: "2027-01", amount: "12000" } }, "2027-01-05");
    if (!pay.ok) throw new Error(pay.error);
    expect(pay.addEntry).toMatchObject({ amountPaise: 12_000_00, walletId: "w", note: "Home · 2027-01" });
    expect(pay.body.entryId).toBe(pay.addEntry!._id);
    expect(applyRequest({ book: pay.book, entries: [pay.addEntry!] }, { path: `/me/personal/loans/${id}/pay`, method: "POST", body: { month: "2027-01", amount: "12000" } }, "2027-01-05")).toEqual({ ok: false, error: "vHhPaid" });
    const x = applyRequest({ book: pay.book, entries: [] }, { path: `/me/personal/loans/${id}/extra`, method: "POST", body: { amount: "5000", date: "2027-01-05", record: false } }, "2027-01-05");
    if (!x.ok) throw new Error(x.error);
    expect(x.addEntry).toBeUndefined();
    expect(x.book.loans![0].extras).toHaveLength(1);
    expect(applyRequest({ book: x.book, entries: [] }, { path: `/me/personal/loans/${id}/extra`, method: "POST", body: { amount: "5", date: "2026-12-01" } }, "2027-01-05")).toEqual({ ok: false, error: "vLoanDate" });
  });
});
