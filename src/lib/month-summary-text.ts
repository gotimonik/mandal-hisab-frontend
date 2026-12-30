import { monthName, type Lang, type T } from "@/i18n/core";
import type { MoneyFmt } from "@/lib/currency";

/** The month's money, from GET /orgs/:id/monthly-report. */
export interface MonthCash {
  haptaCollectedPaise: number;
  upadInterestPaise: number;
  upadReturnedPaise: number;
  otherReceiptsPaise: number;
  loansGivenPaise: number;
  withdrawalsPaidPaise: number;
  otherExpensesPaise: number;
  closingPaise: number;
}

/** The month's summary for the Mandal's WhatsApp group: totals only (no member is named), lines of ₹0 left out. *text* is bold there. */
export function monthSummaryText(x: { t: T; lang: Lang; money: MoneyFmt; mandal: string; month: string; cash: MonthCash; left: { members: number; paise: number } }) {
  const { t, money, cash: c } = x;
  const lines = (list: [Parameters<T>[0], number][]) => list.filter(([, v]) => v > 0).map(([k, v]) => `• ${t(k, { amount: money.fmt(v) })}`);
  const inn = lines([["routine.sumHapta", c.haptaCollectedPaise], ["routine.sumInterest", c.upadInterestPaise], ["routine.sumReturned", c.upadReturnedPaise], ["routine.sumOther", c.otherReceiptsPaise]]);
  const out = lines([["routine.sumGiven", c.loansGivenPaise], ["routine.sumWithdrawn", c.withdrawalsPaidPaise], ["routine.sumExpenses", c.otherExpensesPaise]]);
  return [
    t("routine.sumHead", { mandal: x.mandal, month: monthName(x.lang, x.month) }),
    ...(inn.length ? ["", t("routine.sumIn"), ...inn] : []),
    ...(out.length ? ["", t("routine.sumOut"), ...out] : []),
    "",
    t("routine.sumCash", { amount: money.fmt(c.closingPaise) }),
    x.left.paise > 0 ? t("routine.sumLeft", { amount: money.fmt(x.left.paise), n: x.left.members }) : t("routine.sumAllPaid"),
    "",
    t("routine.sumThanks"),
  ].join("\n");
}
