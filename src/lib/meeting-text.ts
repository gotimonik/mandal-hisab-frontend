import type { T } from "@/i18n/core";
import type { MoneyFmt } from "@/lib/currency";

/** The meeting day's money, from GET /orgs/:id/meeting-sheet. `owing` only on the day itself. */
export interface MeetingMoney {
  totals: { inPaise: number; upadPaise: number; expensePaise: number; withdrawalPaise: number };
  cash: { totalPaise: number };
  owing: { totalPaise: number; rows: unknown[] } | null;
}

/** The meeting's summary for the Mandal's WhatsApp group: totals and decisions, nobody's dues. Lines of ₹0 are left out; *text* is bold there. */
export function meetingText(x: { t: T; money: MoneyFmt; mandal: string; day: string; here: number; marked: number; sheet: MeetingMoney | null; decisions: string[] }) {
  const { t, money, sheet: s } = x;
  const line = (key: Parameters<T>[0], paise: number) => (paise > 0 ? [`• ${t(key, { amount: money.fmt(paise) })}`] : []);
  return [
    t("mmode.txtHead", { mandal: x.mandal, date: x.day }),
    ...(x.marked ? ["", t("mmode.txtCame", { n: x.here, of: x.marked })] : []),
    ...(s
      ? [
          "",
          `• ${t("mmode.txtIn", { amount: money.fmt(s.totals.inPaise) })}`,
          ...line("routine.sumGiven", s.totals.upadPaise),
          ...line("routine.sumWithdrawn", s.totals.withdrawalPaise),
          ...line("routine.sumExpenses", s.totals.expensePaise),
          "",
          t("mmode.txtCash", { amount: money.fmt(s.cash.totalPaise) }),
          ...(s.owing ? [s.owing.totalPaise > 0 ? t("routine.sumLeft", { amount: money.fmt(s.owing.totalPaise), n: s.owing.rows.length }) : t("routine.sumAllPaid")] : []),
        ]
      : []),
    ...(x.decisions.length ? ["", t("mmode.txtDecided"), ...x.decisions.map((d) => `• ${d}`)] : []),
    "",
    t("routine.sumThanks"),
  ].join("\n");
}
