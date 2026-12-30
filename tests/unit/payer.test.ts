import { beforeEach, describe, expect, it } from "vitest";
import { likelyMember, nameMatch, rememberPayer, rememberedMember } from "@/features/collect-day/payer";
import { findPayer } from "@/features/personal/bill-text";

const rows = [
  { memberId: "a", name: "Ramesh Shah", totalPaise: 100000 },
  { memberId: "b", name: "Ramesh Patel", totalPaise: 50000 },
  { memberId: "c", name: "Kiran", totalPaise: 100000 },
  { memberId: "d", name: "મીના જોશી", totalPaise: 100000 },
  { memberId: "e", name: "Ramesh", totalPaise: 0 },
];
const who = (payer: string | null, paise = 0, known?: string) => likelyMember(rows, payer, paise, known)?.memberId ?? null;

describe("whose payment screenshot it is", () => {
  it("compares names word by word, in any order", () => {
    expect(nameMatch("Mr SHAH RAMESHBHAI K", "Ramesh Shah")).toBe(1);
    expect(who("SHAH RAMESH K")).toBe("a");
    expect(who("RAMESH PATEL")).toBe("b");
    expect(who("Kiran Mehta")).toBe("c");
  });
  it("says nothing when it isn't clear", () => {
    expect(who("Suresh Dave", 100000)).toBeNull();
    expect(who(null, 100000)).toBeNull();
    expect(likelyMember([rows[0], { ...rows[0], memberId: "a2" }], "Ramesh Shah", 0)).toBeNull();
    // only the surname: not without the exact amount owed
    expect(who("Mahesh Patel", 70000)).toBeNull();
    expect(who("Mahesh Patel", 50000)).toBe("b");
  });
  it("uses the member picked for that name before", () => {
    expect(who("MEENA JOSHI", 0, "d")).toBe("d");
    // that member has left since
    expect(who("RAMESH SHAH", 0, "gone")).toBe("a");
  });
  it("finds who paid on the screen", () => {
    expect(findPayer("To Mandal\nFrom: RAMESH SHAH (State Bank of India)")).toBe("Ramesh Shah");
    expect(findPayer("Received from\nMeena Joshi\n₹500")).toBe("Meena Joshi");
    expect(findPayer("Debited from\nXXXXXX1234\nFrom: State Bank 1234")).toBeNull();
  });
});

describe("remembering a payer's name", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } };
  });
  it("in this Mandal only, whatever the order of the words", () => {
    rememberPayer("o1", "MEENA JOSHI", "d");
    expect(rememberedMember("o1", "Joshi Meena")).toBe("d");
    expect(rememberedMember("o2", "Joshi Meena")).toBeUndefined();
    expect(rememberedMember("o1", null)).toBeUndefined();
  });
});
