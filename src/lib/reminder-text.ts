import type { Lang, T } from "@/i18n/core";
import { intlLocale, monthName } from "@/i18n/core";
import type { MoneyFmt } from "@/lib/currency";

/**
 * The WhatsApp reminder texts, in sections so a member sees at a glance what is old, what is
 * this month's and the total. Built from a collection-sheet row (GET …/collection-sheet), for
 * one member or for the whole Mandal's group. WhatsApp shows *text* as bold.
 */

export interface ReminderRow {
  memberId: string;
  membershipNumber: string;
  name: string;
  phone?: string | null;
  haptaPaise: number;
  interestPaise: number;
  installmentPaise: number;
  haptaEarlierPaise: number;
  interestEarlierPaise: number;
  installmentEarlierPaise: number;
  earlierPaise: number;
  advanceUsedPaise: number;
  totalPaise: number;
  /** earlier months one by one, oldest first */
  haptaMonths?: { month: string; paise: number }[];
  interestMonths?: { month: string; paise: number }[];
}

export interface ReminderContext {
  t: T;
  lang: Lang;
  money: MoneyFmt;
  mandal: string;
  /** YYYY-MM the reminder is for */
  month: string;
  haptaDueDay: number | null;
  upadDueDay: number | null;
  /** YYYY-MM-DD the figures were worked out on */
  asOf?: string;
}

const RULE = "━━━━━━━━━━━━";

/** "10 Dec" for a day of a YYYY-MM month (the day is kept inside the month) */
function dueOn(lang: Lang, month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const d = new Date(Date.UTC(y, m - 1, Math.min(day, last)));
  return new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn" }).format(d);
}

/** the months under an earlier amount: one line each, or a range when there are many */
function monthLines(c: ReminderContext, months: { month: string; paise: number }[] | undefined) {
  if (!months?.length) return [];
  if (months.length > 12) {
    const from = monthName(c.lang, months[0].month, "short");
    const to = monthName(c.lang, months.at(-1)!.month, "short");
    return [`   • ${c.t("remind.monthsRange", { from, to, n: months.length })}`];
  }
  return months.map((m) => `   • ${monthName(c.lang, m.month, "short")} – ${c.money.fmt(m.paise)}`);
}

/** "Oct, Nov" — the short month names of the earlier months (for the group message) */
function monthsShort(c: ReminderContext, months: { month: string; paise: number }[] | undefined) {
  if (!months?.length) return "";
  if (months.length > 4) return ` (${c.t("remind.nMonths", { n: months.length })})`;
  return ` (${months.map((m) => new Intl.DateTimeFormat(intlLocale(c.lang), { month: "short", timeZone: "UTC" }).format(new Date(`${m.month}-01T00:00:00Z`))).join(", ")})`;
}

/** One member's reminder: earlier months, this month, total — and their own hisab link, when given. */
export function memberReminder(r: ReminderRow, c: ReminderContext, link?: string | null): string {
  const { t, money } = c;
  const month = monthName(c.lang, c.month);
  const linkLines = link ? ["", t("remind.linkLine"), link] : [];
  if (r.totalPaise <= 0) return [t("remind.nothing", { name: r.name, mandal: c.mandal, month }), ...linkLines].join("\n");
  const out: string[] = [t("remind.greeting", { name: r.name }), t("remind.heading", { mandal: c.mandal, month }), ""];

  if (r.earlierPaise > 0) {
    out.push(t("remind.earlier"));
    if (r.haptaEarlierPaise > 0) out.push(t("remind.hapta", { amount: money.fmt(r.haptaEarlierPaise) }), ...monthLines(c, r.haptaMonths));
    if (r.interestEarlierPaise > 0) out.push(t("remind.interest", { amount: money.fmt(r.interestEarlierPaise) }), ...monthLines(c, r.interestMonths));
    if (r.installmentEarlierPaise > 0) out.push(t("remind.installment", { amount: money.fmt(r.installmentEarlierPaise) }));
    out.push("");
  }

  const current = r.haptaPaise + r.interestPaise + r.installmentPaise;
  if (current > 0) {
    out.push(t("remind.thisMonth", { month }));
    const hBy = c.haptaDueDay ? ` ${t("remind.dueBy", { date: dueOn(c.lang, c.month, c.haptaDueDay) })}` : "";
    const uBy = c.upadDueDay ? ` ${t("remind.dueBy", { date: dueOn(c.lang, c.month, c.upadDueDay) })}` : "";
    if (r.haptaPaise > 0) out.push(t("remind.hapta", { amount: money.fmt(r.haptaPaise) }) + hBy);
    if (r.interestPaise > 0) out.push(t("remind.interest", { amount: money.fmt(r.interestPaise) }) + uBy);
    if (r.installmentPaise > 0) out.push(t("remind.installment", { amount: money.fmt(r.installmentPaise) }) + uBy);
    out.push("");
  }

  out.push(RULE, t("remind.total", { amount: money.fmt(r.totalPaise) }));
  if (r.earlierPaise > 0 && current > 0) out.push(t("remind.split", { a: money.fmt(r.earlierPaise), b: money.fmt(current) }));
  if (r.advanceUsedPaise > 0) out.push(t("remind.advance", { amount: money.fmt(r.advanceUsedPaise) }));
  out.push("", t("remind.thanks"), ...linkLines);
  return out.join("\n");
}

/** The whole Mandal's list for its WhatsApp group: each member who has to pay, in sections. */
export function groupReminder(rows: ReminderRow[], c: ReminderContext, opts: { namePaid?: boolean } = {}): string {
  const { t, money } = c;
  const month = monthName(c.lang, c.month);
  const due = rows.filter((r) => r.totalPaise > 0);
  const paid = rows.filter((r) => r.totalPaise <= 0);
  const out: string[] = [t("remind.groupHeading", { mandal: c.mandal, month })];
  const dueParts = [
    c.haptaDueDay ? t("remind.groupHaptaBy", { date: dueOn(c.lang, c.month, c.haptaDueDay) }) : "",
    c.upadDueDay && rows.some((r) => r.interestPaise + r.installmentPaise > 0) ? t("remind.groupUpadBy", { date: dueOn(c.lang, c.month, c.upadDueDay) }) : "",
  ].filter(Boolean);
  if (dueParts.length) out.push(dueParts.join(" · "));
  out.push("");

  if (due.length === 0) out.push(t("remind.groupNobody", { month }), "");
  due.forEach((r, i) => {
    const no = r.membershipNumber.replace(/^M0*/, "");
    out.push(`*${i + 1}. ${r.name}*${no ? ` (${t("remind.no", { no })})` : ""}`);
    const earlier = [
      r.haptaEarlierPaise > 0 && t("remind.shortHapta", { amount: money.fmt(r.haptaEarlierPaise) }) + monthsShort(c, r.haptaMonths),
      r.interestEarlierPaise > 0 && t("remind.shortInterest", { amount: money.fmt(r.interestEarlierPaise) }) + monthsShort(c, r.interestMonths),
      r.installmentEarlierPaise > 0 && t("remind.shortInstallment", { amount: money.fmt(r.installmentEarlierPaise) }),
    ].filter(Boolean);
    const current = [
      r.haptaPaise > 0 && t("remind.shortHapta", { amount: money.fmt(r.haptaPaise) }),
      r.interestPaise > 0 && t("remind.shortInterest", { amount: money.fmt(r.interestPaise) }),
      r.installmentPaise > 0 && t("remind.shortInstallment", { amount: money.fmt(r.installmentPaise) }),
    ].filter(Boolean);
    if (earlier.length) out.push(`   ▸ ${t("remind.groupEarlier", { parts: earlier.join(" · ") })}`);
    if (current.length) out.push(`   ▸ ${t("remind.groupThis", { parts: current.join(" · ") })}`);
    out.push(`   ➤ ${t("remind.groupItemTotal", { amount: money.fmt(r.totalPaise) })}`, "");
  });

  if (opts.namePaid && paid.length) out.push(t("remind.groupAllPaid", { names: paid.map((r) => r.name).join(", ") }), "");

  const total = due.reduce((s, r) => s + r.totalPaise, 0);
  const earlier = due.reduce((s, r) => s + r.earlierPaise, 0);
  out.push(RULE, t("remind.groupTotal", { amount: money.fmt(total), n: due.length }));
  if (earlier > 0 && total > earlier) out.push(t("remind.split", { a: money.fmt(earlier), b: money.fmt(total - earlier) }));
  out.push("", t("remind.groupFooter"));
  return out.join("\n");
}
