import { expect, it } from "vitest";
import { translator } from "@/i18n/core";
import { en } from "@/i18n/dict/en";
import { moneyFmt } from "@/lib/currency";
import { monthSummaryText } from "@/lib/month-summary-text";

const cash = { haptaCollectedPaise: 700_000, upadInterestPaise: 40_000, upadReturnedPaise: 0, otherReceiptsPaise: 0, loansGivenPaise: 2_000_000, withdrawalsPaidPaise: 0, otherExpensesPaise: 0, closingPaise: 3_155_000 };
const make = (left: { members: number; paise: number }) => monthSummaryText({ t: translator(en), lang: "en", money: moneyFmt("INR"), mandal: "Goti Family", month: "2026-12", cash, left });

it("has the month's totals, without the lines that are zero", () => {
  const s = make({ members: 3, paise: 300_000 });
  expect(s).toContain("*Goti Family* – December 2026");
  expect(s).toContain("Hapta: ₹7,000");
  expect(s).toContain("Upad given: ₹20,000");
  expect(s).not.toContain("Expenses");
  expect(s).toContain("₹3,000.00 from 3 members");
});
it("says so when everyone has paid", () => {
  expect(make({ members: 0, paise: 0 })).toContain("Everyone has paid");
});
