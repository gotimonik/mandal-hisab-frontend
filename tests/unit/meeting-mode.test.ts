import { describe, expect, it } from "vitest";
import { afterSending, withWaiting } from "@/features/meetings/marks";
import { meetingText } from "@/lib/meeting-text";
import { translator } from "@/i18n/core";
import { en } from "@/i18n/dict/en";
import { moneyFmt } from "@/lib/currency";

describe("attendance waiting on the phone", () => {
  it("shows this phone's marks over the server's", () => {
    expect(withWaiting({ a: true, b: false }, { b: true, a: null, c: false })).toEqual({ b: true, c: false });
  });
  it("keeps only what changed while it was being sent", () => {
    expect(afterSending({ a: false, b: true, c: null }, { a: true, b: true })).toEqual({ a: false, c: null });
    expect(afterSending({ a: null }, { a: null })).toEqual({});
  });
});

describe("the message for the group", () => {
  const base = { t: translator(en), money: moneyFmt("INR"), mandal: "Shree Ganesh", day: "Sunday, 3 January 2027", here: 12, marked: 14, decisions: ["Hapta stays ₹500"] };
  const sheet = { totals: { inPaise: 700000, upadPaise: 2000000, expensePaise: 0, withdrawalPaise: 0 }, cash: { totalPaise: 1850000 }, owing: { totalPaise: 50000, rows: [{}] } };
  it("has the count, the money and the decisions, and leaves out what is zero", () => {
    const s = meetingText({ ...base, sheet });
    expect(s).toContain("Present: 12 of 14");
    expect(s).toContain("₹7,000");
    expect(s).toContain("Upad given: ₹20,000");
    expect(s).toContain("• Hapta stays ₹500");
    expect(s).not.toContain("Expenses");
    expect(s).not.toMatch(/\{\w+\}|\n\n\n/);
  });
  it("works before attendance, without money rights, and for an older day", () => {
    const s = meetingText({ ...base, marked: 0, here: 0, sheet: null, decisions: [] });
    expect(s).not.toContain("Present");
    expect(s).not.toContain("₹");
    expect(meetingText({ ...base, sheet: { ...sheet, owing: null } })).not.toContain("Still to come");
  });
});
