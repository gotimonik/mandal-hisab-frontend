import { describe, expect, it } from "vitest";
import { parseSpokenEntry } from "@/features/personal/voice-entry";
import { emi, fd, sip } from "@/features/personal/money-math";
import type { PCategory, PWallet } from "@/features/personal/types";

const w = (id: string, name: string, kind: PWallet["kind"], key: string | null = null, upiApp: PWallet["upiApp"] = null): PWallet => ({ _id: id, name, key, kind, upiApp, isArchived: false });
const c = (id: string, kind: "expense" | "income", name: string, key: string | null): PCategory => ({ _id: id, kind, name, key, tone: "slate", icon: null, monthlyBudgetPaise: null, isArchived: false });
const book = {
  wallets: [w("w1", "Cash", "cash", "cash"), w("w2", "Bank / UPI", "bank", "bank"), w("w3", "PhonePe", "upi", null, "phonepe")],
  categories: [c("c1", "expense", "Groceries", "groceries"), c("c2", "expense", "Travel & fuel", "transport"), c("c3", "income", "Salary", "salary"), c("c4", "expense", "Doodhwala", null)],
};
const parse = (s: string) => parseSpokenEntry(s, book, (k) => k.name, (x) => x.name);

describe("quick add by voice", () => {
  it("reads amount, category and wallet in English, Gujarati and Hindi", () => {
    expect(parse("milk 120 cash")).toMatchObject({ amountPaise: 12_000, type: "expense", categoryId: "c1", walletId: "w1" });
    expect(parse("દૂધ 120 રોકડ")).toMatchObject({ amountPaise: 12_000, categoryId: "c1", walletId: "w1" });
    expect(parse("पेट्रोल ५०० बैंक")).toMatchObject({ amountPaise: 50_000, categoryId: "c2", walletId: "w2" });
    expect(parse("petrol 500 phonepe")).toMatchObject({ categoryId: "c2", walletId: "w3" });
  });
  it("knows money coming in, and leaves what it can't tell for the person", () => {
    expect(parse("salary 25,000 bank")).toMatchObject({ amountPaise: 2_500_000, type: "income", categoryId: "c3", walletId: "w2" });
    expect(parse("something")).toMatchObject({ amountPaise: null, categoryId: null, walletId: null });
    expect(parse("doodhwala 900")).toMatchObject({ categoryId: "c4", amountPaise: 90_000 });
    expect(parse("milk 120 cash").note).toBe("milk");
  });
});

describe("money tools", () => {
  it("works out EMI, SIP and FD like the usual calculators", () => {
    expect(Math.round(emi(500_000, 10.5, 60).emi)).toBe(10_747);
    expect(emi(12_000, 0, 12).emi).toBe(1_000);
    expect(Math.round(sip(1_000, 12, 1).value)).toBe(12_809);
    expect(Math.round(fd(100_000, 7, 1).value)).toBe(107_186);
  });
});
