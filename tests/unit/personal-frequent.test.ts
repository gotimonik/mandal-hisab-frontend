import { describe, expect, it } from "vitest";
import { frequentEntries, type RawEntry } from "@/features/personal/offline/model";

let n = 0;
const e = (date: string, over: Partial<RawEntry> = {}): RawEntry => ({ _id: String(++n), type: "expense", amountPaise: 2000, date, walletId: "w1", toWalletId: null, categoryId: "c1", note: "Tea", bill: null, source: null, createdAt: "", ...over });
const live = { wallets: new Set(["w1"]), categories: new Set(["c1", "c2"]) };
const today = "2026-12-29";

describe("Add again", () => {
  it("offers what was noted three times, most often first", () => {
    const tea = ["2026-12-20", "2026-12-21", "2026-12-22"].map((d) => e(d));
    const auto = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"].map((d) => e(d, { note: "auto", categoryId: "c2", amountPaise: 5000 }));
    const once = e("2026-12-24", { note: "shoes" });
    expect(frequentEntries([...tea, ...auto, once], today, live).map((f) => [f.last.note, f.times])).toEqual([["auto", 4], ["Tea", 3]]);
  });
  it("not when it is already noted today, too old, from a Mandal, or its wallet is hidden", () => {
    const days = ["2026-12-20", "2026-12-21", "2026-12-22"];
    expect(frequentEntries([...days.map((d) => e(d)), e(today)], today, live)).toEqual([]);
    expect(frequentEntries(["2026-09-20", "2026-09-21", "2026-09-22"].map((d) => e(d)), today, live)).toEqual([]);
    expect(frequentEntries(days.map((d) => e(d, { source: { organizationId: "o", kind: "hapta", part: "main" } })), today, live)).toEqual([]);
    expect(frequentEntries(days.map((d) => e(d, { walletId: "hidden" })), today, live)).toEqual([]);
  });
});
