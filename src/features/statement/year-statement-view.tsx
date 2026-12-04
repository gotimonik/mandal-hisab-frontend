import Link from "next/link";
import { ShareDocument } from "@/components/app/share-document";
import { PrintButton } from "@/components/app/print-button";
import { formatDate } from "@/lib/format";
import type { MoneyFmt } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { monthName, type Lang, type T } from "@/i18n/core";

export interface YearStatement {
  mandal: { name: string; address: string | null; logoUrl: string | null; registrationNumber: string | null };
  member: { _id: string; name: string; membershipNumber: string; joiningDate: string; shares: number };
  fy: { start: number; label: string; from: string; to: string; complete: boolean };
  asOf: string;
  years: { fy: number; label: string }[];
  savings: { openingPaise: number; haptaPaise: number; interestPaise: number; withdrawnPaise: number; otherPaise: number; closingPaise: number };
  hapta: { duePaise: number; paidPaise: number; unpaidPaise: number };
  upads: { number: string; date: string; monthlyRate: string; principalPaise: number; takenThisYear: boolean; owedAtStartPaise: number; returnedPaise: number; interestPaidPaise: number; owedAtEndPaise: number }[];
  upadTotals: { takenPaise: number; returnedPaise: number; interestPaidPaise: number; owedAtEndPaise: number };
  months: { month: string; haptaPaise: number; interestPaise: number; upadInterestPaidPaise: number; withdrawnPaise: number }[];
}

/** A member's year on one page: shared as a PDF or printed. `base` is the page's own path (year links). */
export function YearStatementView({ y, money, t, lang, base, sharePath }: { y: YearStatement; money: MoneyFmt; t: T; lang: Lang; base: string; sharePath: string }) {
  const row = (label: string, value: number, strong = false, tone?: string) => (
    <div className={cn("flex justify-between gap-3 py-1.5", strong && "border-t pt-2 font-bold")}>
      <dt className={strong ? "" : "text-zinc-600"}>{label}</dt>
      <dd className={cn("tabular-nums", tone)}>{money.fmt(value)}</dd>
    </div>
  );
  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label={t("ystmt.year")} className="flex flex-wrap gap-1.5">
          {y.years.map((x) => (
            <Link key={x.fy} href={`${base}?fy=${x.fy}`} aria-current={x.fy === y.fy.start ? "page" : undefined} className={cn("rounded-full px-3 py-1.5 text-sm ring-1", x.fy === y.fy.start ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-foreground/10")}>
              {t("ystmt.fy", { label: x.label })}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          <ShareDocument targetId="year-statement" fileName={`${y.member.name} ${y.fy.label}`} title={t("ystmt.title", { name: y.member.name, label: y.fy.label })} text={t("ystmt.shareText", { name: y.member.name, label: y.fy.label, mandal: y.mandal.name })} path={sharePath} />
          <PrintButton />
        </div>
      </div>

      <article id="year-statement" className="rounded-2xl bg-white p-6 text-zinc-900 ring-1 ring-zinc-200 print:ring-0 sm:p-8 [&_*]:border-zinc-200">
        <header className="flex flex-col items-center gap-1 border-b pb-4 text-center">
          {y.mandal.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- printed as-is
            <img src={y.mandal.logoUrl} alt="" className="mb-1 h-14 w-auto max-w-40 object-contain" />
          )}
          <h1 className="text-xl font-semibold">{y.mandal.name}</h1>
          {y.mandal.address && <p className="text-xs text-zinc-500">{y.mandal.address}</p>}
          <p className="mt-2 text-lg font-bold">{t("ystmt.heading", { label: y.fy.label })}</p>
          <p className="text-sm text-zinc-600">
            {y.member.name} · {t("ystmt.memberNo", { no: y.member.membershipNumber })} · {formatDate(y.fy.from)} – {formatDate(y.fy.to)}
          </p>
          {!y.fy.complete && <p className="text-xs text-amber-700">{t("ystmt.soFar", { date: formatDate(y.asOf) })}</p>}
        </header>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <section>
            <h2 className="mb-1 font-semibold">{t("ystmt.savings")}</h2>
            <dl className="text-sm">
              {row(t("ystmt.opening"), y.savings.openingPaise)}
              {row(t("ystmt.haptaIn"), y.savings.haptaPaise)}
              {y.savings.interestPaise !== 0 && row(t("ystmt.interestIn"), y.savings.interestPaise)}
              {y.savings.withdrawnPaise !== 0 && row(t("ystmt.withdrawn"), -y.savings.withdrawnPaise, false, "text-rose-700")}
              {y.savings.otherPaise !== 0 && row(t("ystmt.other"), y.savings.otherPaise)}
              {row(t("ystmt.closing"), y.savings.closingPaise, true)}
            </dl>
          </section>
          <section>
            <h2 className="mb-1 font-semibold">{t("ystmt.hapta")}</h2>
            <dl className="text-sm">
              {row(t("ystmt.haptaDue"), y.hapta.duePaise)}
              {row(t("ystmt.haptaPaid"), y.hapta.paidPaise)}
              {row(t("ystmt.haptaUnpaid"), y.hapta.unpaidPaise, true, y.hapta.unpaidPaise > 0 ? "text-rose-700" : undefined)}
            </dl>
          </section>
        </div>

        {y.upads.length > 0 && (
          <section className="mt-5">
            <h2 className="mb-1 font-semibold">{t("ystmt.upad")}</h2>
            <table className="w-full text-sm">
              <thead className="text-xs text-zinc-500">
                <tr className="border-b">
                  <th className="py-1.5 text-left font-medium">{t("ystmt.upadNo")}</th>
                  <th className="py-1.5 text-right font-medium">{t("ystmt.owedStart")}</th>
                  <th className="py-1.5 text-right font-medium">{t("ystmt.returned")}</th>
                  <th className="py-1.5 text-right font-medium">{t("ystmt.interestPaid")}</th>
                  <th className="py-1.5 text-right font-medium">{t("ystmt.owedEnd")}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {y.upads.map((u) => (
                  <tr key={u.number} className="border-b">
                    <td className="py-1.5">
                      {u.number}
                      <span className="block text-xs text-zinc-500">
                        {u.takenThisYear ? t("ystmt.taken", { amount: money.fmt(u.principalPaise), date: formatDate(u.date) }) : formatDate(u.date)} · {u.monthlyRate}%
                      </span>
                    </td>
                    <td className="py-1.5 text-right">{money.fmt(u.owedAtStartPaise)}</td>
                    <td className="py-1.5 text-right">{money.fmt(u.returnedPaise)}</td>
                    <td className="py-1.5 text-right">{money.fmt(u.interestPaidPaise)}</td>
                    <td className="py-1.5 text-right font-semibold">{money.fmt(u.owedAtEndPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="mt-5">
          <h2 className="mb-1 font-semibold">{t("ystmt.byMonth")}</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-zinc-500">
              <tr className="border-b">
                <th className="py-1.5 text-left font-medium">{t("ystmt.month")}</th>
                <th className="py-1.5 text-right font-medium">{t("ystmt.haptaIn")}</th>
                <th className="py-1.5 text-right font-medium">{t("ystmt.interestIn")}</th>
                <th className="py-1.5 text-right font-medium">{t("ystmt.upadInterest")}</th>
                <th className="py-1.5 text-right font-medium">{t("ystmt.withdrawn")}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {y.months.map((m) => (
                <tr key={m.month} className="border-b last:border-0">
                  <td className="py-1.5">{monthName(lang, m.month, "short")}</td>
                  <td className="py-1.5 text-right">{m.haptaPaise ? money.fmt(m.haptaPaise) : "—"}</td>
                  <td className="py-1.5 text-right">{m.interestPaise ? money.fmt(m.interestPaise) : "—"}</td>
                  <td className="py-1.5 text-right">{m.upadInterestPaidPaise ? money.fmt(m.upadInterestPaidPaise) : "—"}</td>
                  <td className="py-1.5 text-right">{m.withdrawnPaise ? money.fmt(m.withdrawnPaise) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <footer className="mt-5 flex justify-between text-xs text-zinc-500">
          <span>{t("ystmt.footer", { date: formatDate(y.asOf) })}</span>
          <span className="font-semibold text-primary">MandalHisab</span>
        </footer>
      </article>
    </div>
  );
}
