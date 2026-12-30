import { describe, expect, it } from "vitest";
import { canChange, isJoined, joinedMay, personName, spentByPerson, type Family } from "@/features/personal/family-rules";
import { applyBookRequest, applyRequest, entryList } from "@/features/personal/offline/local";
import type { BookData, RawEntry } from "@/features/personal/offline/model";

const family: Family = { ownerId: "papa", max: 10, people: [{ _id: "papa", name: "Papa" }, { _id: "mummy", name: "Mummy" }], past: [{ _id: "son", name: "Son" }], invite: null };
const e = (by: string | null, amountPaise: number, date = "2026-12-10", type = "expense") => ({ _id: `${by}${amountPaise}`, by, amountPaise, date, type, note: null, walletId: "w", toWalletId: null, categoryId: null, source: null, bill: null, createdAt: "" }) as unknown as RawEntry;

describe("family book rules (the same as the API's)", () => {
  it("an entry is changed by who added it; the owner looks after those of people who left", () => {
    expect(canChange({ by: "mummy" }, family, "mummy")).toBe(true);
    expect(canChange({ by: "mummy" }, family, "papa")).toBe(false);
    expect(canChange({ by: null }, family, "papa")).toBe(true); // noted before it was shared
    expect(canChange({ by: null }, family, "mummy")).toBe(false);
    expect(canChange({ by: "son" }, family, "papa")).toBe(true);
    expect(canChange({ by: "son" }, family, "mummy")).toBe(false);
    expect(canChange({ by: "anyone" }, null, "papa")).toBe(true); // not a family book
  });
  it("what is set up is the owner's", () => {
    expect(isJoined(family, "mummy")).toBe(true);
    expect(isJoined(family, "papa")).toBe(false);
    for (const [m, w, id, a] of [["POST", "entries"], ["DELETE", "entries", "x"], ["POST", "reminders"], ["POST", "reminders", "x", "paid"], ["POST", "udhar", "x", "lines"], ["POST", "household", "x", "days"]]) expect(joinedMay(m, w, id, a), `${m} ${w}`).toBe(true);
    for (const [m, w, id, a] of [["POST", "wallets"], ["PATCH", "settings"], ["DELETE", "udhar", "x"], ["DELETE", "udhar", "x", "lines"], ["PATCH", "reminders", "x"], ["POST", "occasions"]]) expect(joinedMay(m, w, id, a), `${m} ${w}`).toBe(false);
    const book = { user: "mummy", family, wallets: [], categories: [], settings: {} } as unknown as BookData;
    expect(applyRequest({ book, entries: [] }, { path: "/me/personal/settings", method: "PATCH", body: { monthlyBudget: "5" } }, "2026-12-10")).toEqual({ ok: false, error: "vFamilyOwner" });
    const id = "a".repeat(24);
    const list = { activeId: "m", max: 10, books: [{ _id: "m", name: "Personal", isMain: true }, { _id: id, name: "Home", isMain: false, shared: true, mine: false }] };
    expect(applyBookRequest(list, { path: `/me/personal/books/${id}`, method: "PATCH", body: { name: "X" } })).toEqual({ ok: false, error: "vFamilyOwner" });
  });
  it("adds up what each person spent", () => {
    const rows = [e(null, 100), e("mummy", 300), e("son", 50), e("gone", 7), e("mummy", 999, "2026-11-30"), e("papa", 5000, "2026-12-11", "income")];
    expect(spentByPerson(rows, family, "2026-12-01", "2026-12-31")).toEqual([
      { id: "mummy", name: "Mummy", paise: 300, here: true },
      { id: "papa", name: "Papa", paise: 100, here: true },
      { id: "son", name: "Son", paise: 50, here: false },
      { id: "gone", name: "", paise: 7, here: false },
    ]);
    expect(personName(family, "nobody")).toBe("");
    const book = { user: "papa", family, wallets: [], categories: [], mandalNames: {} } as unknown as BookData;
    expect(entryList(book, rows, { by: "papa" }).total).toBe(2);
    expect(entryList(book, rows, { by: "mummy" }).total).toBe(2);
  });
});
