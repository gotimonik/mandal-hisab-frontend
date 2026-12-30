import { describe, expect, it } from "vitest";
import { notedBefore, spentAgainstLastMonth, type RawEntry } from "@/features/personal/offline/model";

let n = 0;
const e = (date: string, over: Partial<RawEntry> = {}): RawEntry => ({ _id: String(++n).padStart(4, "0"), type: "expense", amountPaise: 2000, date, walletId: "w1", toWalletId: null, categoryId: "c1", note: "Tea", bill: null, source: null, createdAt: "", ...over });
const live = { wallets: new Set(["w1", "w2"]), categories: new Set(["c1", "c2"]) };
const today = "2026-12-29";

describe("Same as before", () => {
  const list = [e("2026-12-01"), e("2026-12-02", { note: "tea ", walletId: "w2" }), e("2026-12-03", { note: "Auto", categoryId: "c2" }), e("2026-01-03", { note: "School fee" }), e("2026-12-04", { type: "income", note: "Salary" })];
  it("offers the notes used most lately, filled in as they were last time", () => {
    const r = notedBefore(list, "expense", "", today, live);
    expect(r.map((x) => [x.note, x.times, x.last.walletId])).toEqual([["tea", 2, "w2"], ["Auto", 1, "w1"]]);
  });
  it("finds older ones by what is typed", () => {
    expect(notedBefore(list, "expense", "sch", today, live).map((x) => x.note)).toEqual(["School fee"]);
    expect(notedBefore(list, "income", "", today, live).map((x) => x.note)).toEqual(["Salary"]);
  });
  it("not those of a hidden wallet or category, a Mandal or udhar", () => {
    expect(notedBefore([e(today, { walletId: "x" }), e(today, { categoryId: "x" }), e(today, { source: { organizationId: "o", kind: "hapta", part: "main" } }), e(today, { udhar: { personId: "p", lineId: "l" } })], "expense", "", today, live)).toEqual([]);
  });
});

describe("against last month", () => {
  const list = [e("2026-11-05", { amountPaise: 100 }), e("2026-11-30", { amountPaise: 50 }), e("2026-12-05", { amountPaise: 300 }), e("2026-12-05", { type: "income", amountPaise: 999 })];
  it("compares the same days", () => {
    expect(spentAgainstLastMonth(list, "2026-12-01", "2026-12-10")).toEqual({ nowPaise: 300, beforePaise: 100 });
  });
  it("a whole month against the whole month before", () => {
    expect(spentAgainstLastMonth(list, "2026-12-01", "2026-12-31")).toEqual({ nowPaise: 300, beforePaise: 150 });
  });
});
