import { describe, expect, it } from "vitest";
import { addParts, entryParts, isTemporary, NO_PARTS, partsLeft, partsTotal, splitPayment, stillToCount, type JustPaid } from "@/features/collect-day/queue";

const due = { hapta: 100_000, interest: 20_000, installment: 0 };

describe("Collection day amounts", () => {
  it("a part payment is taken off once: before the page updates and after", () => {
    const paid = splitPayment(40_000, due);
    const just: JustPaid = { due: partsTotal(due), parts: paid };
    // just recorded, the page still shows the old due
    expect(partsTotal(partsLeft(due, stillToCount(just, 120_000)))).toBe(80_000);
    // the page now shows ₹800 left: not ₹400
    const fresh = partsLeft(due, paid);
    expect(partsTotal(partsLeft(fresh, stillToCount(just, partsTotal(fresh))))).toBe(80_000);
  });

  it("a second entry covers only what is left, not the same hapta again", () => {
    const first = splitPayment(100_000, due);
    expect(first).toEqual({ hapta: 100_000, interest: 0, installment: 0 });
    const second = splitPayment(20_000, partsLeft(due, addParts(NO_PARTS, first)));
    expect(second).toEqual({ hapta: 0, interest: 20_000, installment: 0 });
  });

  it("reads back the parts of an entry kept on the phone", () => {
    expect(entryParts({ body: { hapta: "500.50", interest: "0", installment: "1000" } })).toEqual({ hapta: 50_050, interest: 0, installment: 100_000 });
  });

  it("keeps an entry the server gave no proper answer to; a real refusal isn't sent again", () => {
    expect(["UNAVAILABLE", "ERROR", "INTERNAL", undefined].every(isTemporary)).toBe(true);
    expect(["DUPLICATE_SUSPECTED", "BAD_REQUEST", "CONFLICT", "FORBIDDEN"].some(isTemporary)).toBe(false);
  });
});
