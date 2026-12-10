import { describe, expect, it } from "vitest";
import { bestSpokenEntry, parseSpokenEntry } from "@/features/personal/voice-entry";
import { spokenAmount, spokenNumber } from "@/lib/spoken-number";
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

describe("amounts said in words", () => {
  const rs = (t: string) => spokenNumber(t)?.rupees ?? null;
  it("reads Gujarati", () => {
    expect(rs("દૂધ એકસો વીસ રોકડ")).toBe(120);
    expect(rs("પાંચસો")).toBe(500);
    expect(rs("પાંચ સો રૂપિયા")).toBe(500);
    expect(rs("બે હજાર પાંચસો")).toBe(2_500);
    expect(rs("દોઢ હજાર")).toBe(1_500);
    expect(rs("અઢી લાખ")).toBe(250_000);
    expect(rs("સવા સો")).toBe(125);
    expect(rs("સાડા ત્રણ હજાર")).toBe(3_500);
    expect(rs("પેટ્રોલ ૫૦૦")).toBe(500);
    expect(rs("દૂધના 120 છે")).toBe(120);
    expect(rs("5 હજાર બેંક")).toBe(5_000);
  });
  it("reads Hindi and English", () => {
    expect(rs("दूध एक सौ बीस")).toBe(120);
    expect(rs("पाँच सौ नकद")).toBe(500);
    expect(rs("डेढ़ हज़ार")).toBe(1_500);
    expect(rs("पेट्रोल ढाई सौ")).toBe(250);
    expect(rs("salary twenty five thousand")).toBe(25_000);
    expect(rs("milk one hundred twenty cash")).toBe(120);
    expect(rs("rent 2.5 lakh")).toBe(250_000);
    expect(rs("paid for a coffee 50")).toBe(50);
    expect(rs("nothing here")).toBeNull();
    // Gujarati heard by an English recognizer
    expect(rs("ek so vees recharge")).toBe(120);
    expect(rs("panch hajar")).toBe(5_000);
  });
  it("fills an entry from Gujarati words, leaving them out of the note", () => {
    expect(parse("દૂધ એકસો વીસ રોકડ")).toMatchObject({ amountPaise: 12_000, categoryId: "c1", walletId: "w1", note: "દૂધ" });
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

describe("voice: the right amount, from the best guess", () => {
  const amt = (t: string) => spokenAmount(t)?.rupees ?? null;
  it("skips quantities and prefers the number said with rupees", () => {
    expect(amt("milk 2 litre 120")).toBe(120);
    expect(amt("2 kilo sugar 90 rupees")).toBe(90);
    expect(amt("દૂધ 2 લીટર 120 રોકડ")).toBe(120);
    expect(amt("₹450 for 3 packets")).toBe(450);
    expect(amt("petrol 500")).toBe(500);
    expect(amt("nothing")).toBeNull();
  });
  it("reads hundreds the way they're said in Indian English", () => {
    expect(amt("milk one twenty cash")).toBe(120);
    expect(amt("two fifty petrol")).toBe(250);
    expect(amt("twenty five thousand")).toBe(25_000);
    expect(amt("one hundred twenty")).toBe(120);
  });
  it("keeps the quantity in the note, not the money", () => {
    expect(parse("milk 2 litre 120 cash")).toMatchObject({ amountPaise: 12_000, walletId: "w1", note: "milk 2 litre" });
    expect(parse("पेट्रोल ५०० बैंक").note).toBe("पेट्रोल");
  });
  it("of the phone's guesses, keeps the one with an amount, category and wallet", () => {
    const best = bestSpokenEntry(["mill 120", "milk 120 cash", "milk cash"], book, (k) => k.name, (x) => x.name);
    expect(best?.text).toBe("milk 120 cash");
    expect(best?.entry).toMatchObject({ amountPaise: 12_000, categoryId: "c1", walletId: "w1" });
    expect(bestSpokenEntry([""], book, (k) => k.name, (x) => x.name)).toBeNull();
  });
});
