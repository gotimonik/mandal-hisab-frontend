import { describe, expect, it, vi } from "vitest";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false, isPluginAvailable: () => false } }));
import { planLocalReminders, type LocalWords } from "@/features/personal/local-reminders";
import type { BookData, RawEntry } from "@/features/personal/offline/model";

const words: LocalWords = {
  payTitle: (t) => `Pay ${t}`,
  collectTitle: (t) => `Collect ${t}`,
  due: (a, w) => `${a ?? "-"} @ ${w}`,
  nudgeTitle: "Nudge",
  nudgeBody: "Note today",
  udharBody: "Udhar due",
  shortTitle: (a, x) => `${a} short for ${x}`,
  shortBody: (d) => d,
  emiTitle: (a) => `EMI ${a}`,
  emiBody: (n) => n,
  weekTitle: (s) => `Week ${s}`,
  weekBody: (a, d) => (d === null ? "see" : `${d < 0 ? "less" : "more"} ${a}`),
};
/** 9 Dec 2026, 10:00 India time */
const NOW = Date.UTC(2026, 11, 9, 4, 30);
const ist = (d: string, hm: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), Number(hm.slice(0, 2)), Number(hm.slice(3))) - 330 * 60_000;

const rem = (over: Partial<NonNullable<BookData["reminderDocs"]>[number]>) => ({
  _id: "r1", kind: "pay" as const, title: "Rent", note: null, person: null, phone: null, amountPaise: 1_200_000, categoryId: null, walletId: null,
  repeat: "monthly" as const, dueDate: "2026-12-10", time: "09:00", anchorDay: 10, remindBeforeMinutes: 60, notifiedFor: null, isActive: true, lastPaidDate: null, ...over,
});
const book = (over: Partial<BookData>): BookData => ({ reminderDocs: [], udhar: [], settings: { monthlyBudgetPaise: null, budgetAlerts: true, nudgeTime: null }, isMain: true, ...over }) as unknown as BookData;
const entry = (date: string, createdAt: string) => ({ _id: "e", date, createdAt }) as unknown as RawEntry;

describe("reminders rung by the phone itself", () => {
  it("rings each reminder at its time, minus 'remind before', India time", () => {
    const [p] = planLocalReminders(book({ reminderDocs: [rem({})] }), [], words, NOW);
    expect(p.at).toBe(ist("2026-12-10", "08:00"));
    expect(p.title).toBe("Pay Rent");
    expect(p.body).toContain("₹12,000");
    expect(p.link).toBe("/personal/reminders");
  });
  it("moves a repeating reminder on once it has rung, or its time passed; skips paid-off and past one-time ones", () => {
    const rung = planLocalReminders(book({ reminderDocs: [rem({ notifiedFor: "2026-12-10" })] }), [], words, NOW);
    expect(rung[0].at).toBe(ist("2027-01-10", "08:00"));
    const past = planLocalReminders(book({ reminderDocs: [rem({ dueDate: "2026-11-10" })] }), [], words, NOW);
    expect(past[0].at).toBe(ist("2026-12-10", "08:00"));
    expect(planLocalReminders(book({ reminderDocs: [rem({ repeat: "once", dueDate: "2026-12-01" })] }), [], words, NOW)).toEqual([]);
    expect(planLocalReminders(book({ reminderDocs: [rem({ isActive: false })] }), [], words, NOW)).toEqual([]);
    expect(planLocalReminders(book({ reminderDocs: [rem({ kind: "receive", person: "Raju" })] }), [], words, NOW)[0].title).toBe("Collect Raju");
  });
  it("the evening reminder: 7 days ahead, today's only if nothing was noted or udhar is due", () => {
    const b = book({ settings: { monthlyBudgetPaise: null, budgetAlerts: true, nudgeTime: "20:30" } });
    const none = planLocalReminders(b, [], words, NOW);
    expect(none).toHaveLength(7);
    expect(none[0].at).toBe(ist("2026-12-09", "20:30"));
    const noted = planLocalReminders(b, [entry("2026-12-09", "2026-12-09T05:00:00.000Z")], words, NOW);
    expect(noted).toHaveLength(6);
    expect(noted[0].at).toBe(ist("2026-12-10", "20:30"));
    const udhar = { _id: "u", isArchived: false, remindOn: "2026-12-08", lines: [{ type: "gave", amountPaise: 50_000 }] };
    const due = planLocalReminders(book({ ...b, udhar: [udhar] } as Partial<BookData>), [entry("2026-12-09", "2026-12-09T05:00:00.000Z")], words, NOW);
    expect(due[0]).toMatchObject({ at: ist("2026-12-09", "20:30"), body: "Udhar due", link: "/personal/udhar" });
    // an extra book has no evening reminder (it belongs to the main book)
    expect(planLocalReminders({ ...b, isMain: false } as BookData, [], words, NOW)).toEqual([]);
  });
  it("gives the week's spending on Sunday at 7, once something was spent", () => {
    const on = book({ settings: { monthlyBudgetPaise: null, budgetAlerts: true, nudgeTime: null, weekly: true } });
    const spend = (date: string, rupees: number) => ({ _id: date, type: "expense", date, createdAt: `${date}T06:00:00Z`, amountPaise: rupees * 100 }) as unknown as RawEntry;
    // 9 Dec 2026 is a Wednesday: the week is 7–13 Dec
    const rows = [spend("2026-12-07", 200), spend("2026-12-09", 300), spend("2026-12-06", 700), spend("2026-11-30", 100), spend("2026-11-29", 5000)];
    const [w, ...more] = planLocalReminders(on, rows, words, NOW);
    expect(more).toEqual([]);
    expect(w.at).toBe(ist("2026-12-13", "19:00"));
    expect(w.title).toBe("Week ₹500");
    expect(w.body).toBe("less ₹300");
    expect(w.link).toBe("/personal/week?w=2026-12-07");
    expect(planLocalReminders(on, [spend("2026-12-08", 50)], words, NOW)[0].body).toBe("see");
    expect(planLocalReminders(on, [spend("2026-12-06", 700)], words, NOW)).toEqual([]);
    expect(planLocalReminders(book({}), rows, words, NOW)).toEqual([]);
    // Sunday evening, after it rang: nothing more for this week
    expect(planLocalReminders(on, rows, words, ist("2026-12-13", "19:30"))).toEqual([]);
  });
  it("warns three days before a payment the money won't reach", () => {
    const rent = { _id: "r", kind: "pay", title: "Rent", amountPaise: 900_000, repeat: "once", dueDate: "2026-12-20", time: "09:00", anchorDay: 20, remindBeforeMinutes: 0, isActive: true, notifiedFor: "2026-12-20", categoryId: null };
    const b = (rupees: number, over = {}) => book({ settings: { monthlyBudgetPaise: null, budgetAlerts: true, salaryDay: 1 }, categories: [], wallets: [{ _id: "w", openingBalancePaise: rupees * 100, isArchived: false }], reminderDocs: [{ ...rent, ...over }] } as unknown as Partial<BookData>);
    expect(planLocalReminders(b(7000), [], words, NOW)).toEqual([expect.objectContaining({ at: ist("2026-12-17", "10:00"), title: "₹2,000 short for Rent", link: "/personal/spend" })]);
    expect(planLocalReminders(b(9000), [], words, NOW)).toEqual([]);
    // nearer than that: tomorrow morning
    expect(planLocalReminders(b(0, { dueDate: "2026-12-10", notifiedFor: "2026-12-10" }), [], words, NOW)[0].at).toBe(ist("2026-12-10", "10:00"));
  });
});
