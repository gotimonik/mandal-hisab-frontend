import { describe, expect, it } from "vitest";
import { amountWords, decide, grouped, type Line } from "@/features/personal/amount-look";
import { findUpiReference, isPaymentScreen, parseBillText, paymentProblem } from "@/features/personal/bill-text";
import { walletFor } from "@/features/personal/payment-read";
import type { PWallet } from "@/features/personal/types";

const SCREEN = `To Goti Family Mandal
31,000
Completed
28 Dec 2026, 8:15 pm
State Bank 1234
UPI transaction ID
436512345178
From: RAMESH SHAH`;
const read = (text: string, look?: Parameters<typeof parseBillText>[1]["look"]) => parseBillText(text, { today: "2026-12-30", categories: [], look });

describe("the ₹ sign misread as a digit", () => {
  it("drops the digit when the Hindi reader sees ₹", () => {
    expect(decide("31,000", "र,000", "1,000")).toEqual({ value: 1000, sure: true });
    expect(decide("349.50", "र49.50", "49.50")).toEqual({ value: 49.5, sure: true });
    expect(decide("¥500", "र500", "500")).toEqual({ value: 500, sure: true });
    // left out altogether
    expect(decide("1,000", "₹1,000", "1,000")).toEqual({ value: 1000, sure: true });
  });
  it("keeps a real first digit", () => {
    expect(decide("₹31,000", "र31,000", "31,000")).toEqual({ value: 31000, sure: true });
    expect(decide("500", "500", "00")).toEqual({ value: 500, sure: true });
  });
  it("isn't sure when the readings disagree or the commas are wrong", () => {
    expect(decide("31,000", "र,000", "7,000")?.sure).toBe(false);
    expect(decide("2120", "2१20", "120")?.sure).toBe(false);
    expect(decide("500", "र500", "")?.sure).toBe(false);
    expect([grouped("1,25,000"), grouped("15,000.00"), grouped("1000"), grouped("31,00")]).toEqual([true, true, false, false]);
  });
  it("an unsure amount is left for the person, never guessed", () => {
    expect(read(SCREEN, { value: 31000, sure: false }).amount).toBeNull();
    expect(read(SCREEN, null).amount).toBeNull();
    expect(read(SCREEN, { value: 1000, sure: true }).amount).toBe("1000.00");
    // "Rs." is letters: nothing to misread
    expect(read(`Paid to Meena\nRs. 1,500\nUTR 436512345178`, null).amount).toBe("1500.00");
  });
});

describe("where the amount can be", () => {
  const w = (text: string, x0: number, x1: number, y0 = 0, h = 20) => ({ text, bbox: { x0, x1, y0, y1: y0 + h } });
  const line = (...words: ReturnType<typeof w>[]): Line => ({ words, bbox: { x0: 0, x1: 400, y0: 0, y1: 20 } });
  it("the biggest first; not account numbers, dates or references", () => {
    const found = amountWords([line(w("State", 0, 40), w("Bank", 45, 80), w("1234", 85, 120)), line(w("28", 0, 20), w("Dec", 25, 50), w("2026,", 55, 90)), line(w("436512345178", 0, 120)), line(w("Dairy", 0, 50), w("¥500", 300, 340)), line(w("31,000", 100, 300, 50, 60))]);
    expect(found.map((x) => x.text)).toEqual(["31,000", "¥500"]);
  });
});

describe("a payment screenshot", () => {
  it("is told apart from a bill paid by UPI", () => {
    expect(isPaymentScreen(SCREEN)).toBe(true);
    expect(isPaymentScreen("SHREE RESTAURANT\nGrand Total 450\nPaid by UPI\nTransaction id 99")).toBe(false);
  });
  it("gives the UPI reference only from a line that names it", () => {
    expect(findUpiReference(SCREEN)).toBe("436512345178");
    expect(findUpiReference("UTR: 4365 1234 5178")).toBe("436512345178");
    expect(findUpiReference("Paid to 919876543210\nTransaction ID\nT2612271942388123456789")).toBeNull();
  });
  it("says when the payment failed or is still waiting", () => {
    expect(paymentProblem("Payment failed\n₹500")).toBe("failed");
    expect(paymentProblem("Transaction Pending\n₹500")).toBe("pending");
    expect(paymentProblem(SCREEN)).toBeNull();
  });
  it("picks the wallet of the app it came from", () => {
    const wallets = [{ _id: "bank", kind: "bank" }, { _id: "g", kind: "upi", upiApp: "gpay" }, { _id: "p", kind: "upi", upiApp: "phonepe" }, { _id: "old", kind: "cash", isArchived: true }] as unknown as PWallet[];
    expect(walletFor({ walletKind: "upi", upiApp: "phonepe" }, wallets)?._id).toBe("p");
    expect(walletFor({ walletKind: "upi", upiApp: null }, wallets.slice(0, 1))?._id).toBe("bank");
    expect(walletFor({ walletKind: "cash", upiApp: null }, wallets)).toBeUndefined();
  });
});
