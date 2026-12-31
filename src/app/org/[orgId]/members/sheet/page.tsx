import type { ReactNode } from "react";
import { api } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { ShareDocument } from "@/components/app/share-document";
import { PrintButton } from "@/components/app/print-button";
import { OrgLogo } from "@/components/app/org-logo";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";

export const metadata = { title: "Hisab sheet" };

interface Sheet {
  asOf: string;
  mandal: string;
  rows: { memberId: string; membershipNumber: string; name: string; shares: number; savingsPaise: number; haptaDuePaise: number; upadPaise: number; interestDuePaise: number; interestPrevDuePaise: number; interestMonthDuePaise: number; interestPaidMonthPaise: number; pendingPaise: number; sharePaise: number; netPaise: number }[];
  shareTotalPaise: number;
  netTotalPaise: number;
  holders: { accountId: string; name: string; type: string; balancePaise: number }[];
  movements: { date: string; from: string; to: string; amountPaise: number; note: string | null }[];
  totals: { shares: number; savingsPaise: number; haptaDuePaise: number; upadPaise: number; interestDuePaise: number; interestPrevDuePaise: number; interestMonthDuePaise: number; interestPaidMonthPaise: number; pendingPaise: number };
  month: string;
  cashPaise: number;
  totalPaise: number;
  members: number;
  byShares: boolean;
  parts: number;
  eachPaise: number;
}


/** the sheet's one colour: a calm green; red only for money someone still owes */
const GREEN = "#1d6b4a";

/** soft initial circles (dark text on a light tint: AA contrast) */
const AVATAR = ["bg-emerald-100 text-emerald-800", "bg-sky-100 text-sky-800", "bg-amber-100 text-amber-900", "bg-violet-100 text-violet-800", "bg-rose-100 text-rose-800", "bg-teal-100 text-teal-800"];

/** the sheet is drawn this wide when shared, whatever the screen */
const SHEET_WIDTH = 960;

export default async function HisabSheetPage({ params }: PageProps<"/org/[orgId]/members/sheet">) {
  const { orgId } = await params;
  const [org, s, money, { t }] = await Promise.all([getOrg(orgId), api<Sheet>(`/orgs/${orgId}/members-sheet`), getMoney(orgId), getT()]);
  const date = formatDate(s.asOf);
  const showHapta = s.totals.haptaDuePaise > 0;
  const nil = <span className="text-zinc-400" aria-label="0">—</span>;
  const amount = (p: number, className?: string) => (p ? <span className={cn("whitespace-nowrap tabular-nums", className)}>{money.short(p)}</span> : nil);
  const tot = s.totals;
  const parts: { value: number; label: string; dot: string; sub?: string }[] = [
    { value: s.cashPaise, label: t("dash.shareCash"), dot: "bg-emerald-500" },
    { value: tot.upadPaise, label: t("dash.shareUpad"), dot: "bg-orange-500" },
    { value: tot.haptaDuePaise, label: t("dash.shareHapta2"), dot: "bg-indigo-500" },
    {
      value: tot.interestDuePaise,
      label: t("dash.shareInterest"),
      dot: "bg-amber-500",
      // this month's picture of the upad interest, when there's any
      sub: tot.interestDuePaise || tot.interestPaidMonthPaise ? `${t("sheet.subPrev")} ${money.short(tot.interestPrevDuePaise)} · ${t("sheet.subMonth")} ${money.short(tot.interestMonthDuePaise)} · ${t("sheet.subPaid")} ${money.short(tot.interestPaidMonthPaise)}` : undefined,
    },
  ];
  const moves = s.movements;
  const showCash = s.holders.length > 1 || s.movements.length > 0;
  const td = "px-1.5 py-3 text-center";

  /** a phone: one card per member instead of the wide table (not printed, never in the shared copy) */
  const memberCards = () => {
    const cell = (label: string, value: ReactNode) => (
      <div className="min-w-0">
        <dt className="text-[11.5px] text-zinc-500">{label}</dt>
        <dd className="text-[14px]">{value}</dd>
      </div>
    );
    return (
      <ul className="mt-6 flex flex-col gap-2.5 @3xl:hidden print:!hidden" aria-label={t("sheet.title")}>
        {s.rows.length === 0 && <li className="rounded-2xl py-8 text-center text-zinc-500 ring-1 ring-zinc-200">{t("sheet.none")}</li>}
        {s.rows.map((r, i) => {
          const interest = r.interestPrevDuePaise || r.interestMonthDuePaise || r.interestPaidMonthPaise;
          return (
            <li key={r.memberId} className="rounded-2xl bg-white p-3 ring-1 ring-zinc-200">
              <div className="flex items-center gap-2">
                <span aria-hidden className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold", AVATAR[i % AVATAR.length])}>{r.name.slice(0, 1)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <b className="truncate text-[0.9375rem] font-semibold">{r.name}</b>
                    {r.shares > 1 && <span className="shrink-0 rounded-md bg-violet-100 px-1.5 text-[12px] font-semibold text-violet-800">{t("sheet.sharesX", { n: r.shares })}</span>}
                  </span>
                  <span className="block text-[12px] text-zinc-500 tabular-nums">
                    {t("sheet.colNo")} {r.membershipNumber.replace(/^M0*/, "")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[11px] text-zinc-500">{t("sheet.colNet")}</span>
                  <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-[14px] font-bold whitespace-nowrap tabular-nums", r.netPaise < 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-900")}>{money.short(r.netPaise)}</span>
                </span>
              </div>
              <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-2 border-t border-zinc-100 pt-2.5">
                {cell(t("sheet.colSavings"), amount(r.savingsPaise, "font-semibold"))}
                {cell(t("sheet.colUpad"), amount(r.upadPaise, "font-semibold text-orange-800"))}
                {showHapta && cell(t("sheet.colHapta"), amount(r.haptaDuePaise, "font-semibold text-rose-600"))}
              </dl>
              {interest > 0 && (
                <div className="mt-2 rounded-xl bg-amber-50/60 px-2.5 py-2 ring-1 ring-amber-100">
                  <p className="text-[11.5px] font-semibold text-amber-950">{t("sheet.intGroup")}</p>
                  <dl className="mt-1 grid grid-cols-3 gap-x-3">
                    {cell(t("sheet.subPrev"), amount(r.interestPrevDuePaise, "font-semibold text-rose-700"))}
                    {cell(t("sheet.subMonth"), amount(r.interestMonthDuePaise, "font-semibold text-amber-800"))}
                    {cell(t("sheet.subPaid"), amount(r.interestPaidMonthPaise, "font-semibold text-emerald-800"))}
                  </dl>
                </div>
              )}
            </li>
          );
        })}
        <li className="rounded-2xl bg-emerald-50 p-3 text-emerald-950 ring-1 ring-emerald-200">
          <div className="flex items-center justify-between gap-2">
            <b className="text-[0.9375rem]">{t("sheet.total")}</b>
            <span className="font-bold tabular-nums">{money.short(s.netTotalPaise)}</span>
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-2 border-t border-emerald-100 pt-2 font-semibold tabular-nums">
            {cell(t("sheet.colSavings"), money.short(tot.savingsPaise))}
            {cell(t("sheet.colUpad"), money.short(tot.upadPaise))}
            {showHapta && cell(t("sheet.colHapta"), <span className="text-rose-600">{money.short(tot.haptaDuePaise)}</span>)}
            {cell(t("sheet.subPrev"), <span className="text-rose-700">{money.short(tot.interestPrevDuePaise)}</span>)}
            {cell(t("sheet.subMonth"), <span className="text-amber-800">{money.short(tot.interestMonthDuePaise)}</span>)}
            {cell(t("sheet.subPaid"), <span className="text-emerald-800">{money.short(tot.interestPaidMonthPaise)}</span>)}
          </dl>
        </li>
      </ul>
    );
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={t("sheet.title")}
        description={t("sheet.desc")}
        actions={
          <div className="no-print flex gap-2">
            <ShareDocument targetId="hisab-sheet" paged pageWidth={SHEET_WIDTH} fileName={`${s.mandal} hisab ${s.asOf.slice(0, 10)}`} title={`${s.mandal} — ${t("sheet.title")}`} text={t("sheet.shareText", { mandal: s.mandal, date })} path={`/org/${orgId}/members/sheet`} />
            <PrintButton />
          </div>
        }
      />
      {/* laid out by its own width (@container): cards on a phone, the full table when wide — and the
          shared image / PDF is always drawn 960px wide, so it is the table whatever the screen */}
      <div className="pb-2">
        <article id="hisab-sheet" className="@container w-full rounded-3xl bg-white text-zinc-900 shadow-card ring-1 ring-zinc-200 print:rounded-none print:shadow-none print:ring-0">
          <div className="px-4 py-5 @3xl:px-8 @3xl:py-7 print:p-0">
          {/* the Mandal */}
          <header data-row className="-mx-1 -mt-1 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl @3xl:-mx-3 @3xl:-mt-2 @3xl:flex-nowrap @3xl:gap-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-white px-4 py-4 ring-1 ring-emerald-100">
            <div className="flex min-w-0 items-center gap-3.5">
              <OrgLogo logoUrl={org.logoUrl} className="size-12 rounded-full shadow-sm ring-2 ring-white @3xl:size-14">
                <span className="flex size-12 @3xl:size-14 items-center justify-center rounded-full text-2xl font-bold text-white" style={{ backgroundColor: GREEN }}>
                  {s.mandal.slice(0, 1)}
                </span>
              </OrgLogo>
              <div className="min-w-0">
                <h2 className="truncate text-[1.3125rem] leading-tight font-bold @3xl:text-[1.625rem]" style={{ color: GREEN }}>
                  {s.mandal}
                </h2>
                <p className="text-[0.9375rem] text-zinc-500">
                  {t("sheet.title")} · {t("sheet.asOf", { date })}
                </p>
              </div>
            </div>
            <p className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[14px] font-medium text-emerald-800 shadow-sm ring-1 ring-emerald-100">{t("sheet.members", { n: s.members, shares: s.totals.shares })}</p>
          </header>

          {/* each member's share, and what it's made of (same layout as the dashboard card) */}
          <section data-row aria-label={s.byShares ? t("dash.shareHapta") : t("dash.shareMember")} className="flex flex-col overflow-hidden rounded-2xl ring-1 ring-zinc-200 @2xl:flex-row">
            <div className="flex shrink-0 flex-col @2xl:w-64 justify-center gap-1 px-5 py-5 text-white" style={{ backgroundImage: "linear-gradient(135deg, #12805f 0%, #0d6b72 100%)" }}>
              <p className="text-[14px] text-white/85">{s.byShares ? t("dash.shareHapta") : t("dash.shareMember")}</p>
              <p className="text-[1.875rem] leading-tight font-extrabold tabular-nums @2xl:text-[2.125rem]">{money.short(s.eachPaise)}</p>
              <p className="text-[13.5px] text-white/85">
                {s.byShares ? t("dash.shareDivShares", { total: money.short(s.totalPaise), shares: s.parts, n: s.members }) : t("dash.shareDiv", { total: money.short(s.totalPaise), n: s.parts })}
              </p>
            </div>
            <div className="min-w-0 flex-1 px-4 py-3 @2xl:px-5">
              <ul className="divide-y divide-zinc-100 text-[14.5px]">
                {parts.map((x) => (
                  <li key={x.label} className="py-2">
                    <span className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 text-zinc-800">
                        <span aria-hidden className={cn("size-2.5 rounded-full", x.dot)} />
                        {x.label}
                      </span>
                      <span className={cn("font-semibold tabular-nums", x.value ? "text-zinc-900" : "text-zinc-400")}>{money.short(x.value)}</span>
                    </span>
                    {x.sub && <span className="mt-0.5 block pl-5 text-[12.5px] text-zinc-500">{x.sub}</span>}
                  </li>
                ))}
                <li className="flex items-center justify-between gap-3 py-2 font-bold text-zinc-900">
                  <span>{t("dash.shareTotal")}</span>
                  <span className="tabular-nums">{money.short(s.totalPaise)}</span>
                </li>
              </ul>
              <p className="mt-0.5 text-[12.5px] text-zinc-500">{s.byShares ? t("dash.shareNoteShares") : t("dash.shareNoteMembers")}</p>
            </div>
          </section>

          {/* who holds the cash, and how it moved between them */}
          {showCash && (
            <section data-row className={cn("mt-5 grid grid-cols-1 gap-3", moves.length > 0 && "@2xl:grid-cols-2")}>
              <div className="rounded-2xl px-4 py-3.5 ring-1 ring-zinc-200">
                <h3 className="text-[0.9375rem] font-bold text-zinc-900">{t("sheet.holdersTitle")}</h3>
                <ul className="mt-2 divide-y divide-zinc-100 text-[14px]">
                  {s.holders.map((h) => (
                    <li key={h.accountId} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate text-zinc-800">{h.name}</span>
                      <span className="font-semibold tabular-nums">{money.short(h.balancePaise)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-2 pt-2 font-bold">
                    <span>{t("sheet.holdersTotal")}</span>
                    <span className="tabular-nums">{money.short(s.holders.reduce((a, h) => a + h.balancePaise, 0))}</span>
                  </li>
                </ul>
              </div>
              {moves.length > 0 && (
                <div className="rounded-2xl px-4 py-3.5 ring-1 ring-zinc-200">
                  <h3 className="text-[0.9375rem] font-bold text-zinc-900">{t("sheet.movesTitle")}</h3>
                  <ul className="mt-2 divide-y divide-zinc-100 text-[14px]">
                    {moves.map((m, i) => (
                      <li key={i} className="py-1.5">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 text-zinc-700">
                            <span className="text-zinc-500">{formatDate(m.date)}</span> · {m.from} → <b className="font-semibold text-zinc-900">{m.to}</b>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">{money.short(m.amountPaise)}</span>
                        </span>
                        {m.note && <span className="block text-[13px] text-zinc-500">“{m.note}”</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* every member */}
          {memberCards()}
          <div className="mt-6 hidden overflow-hidden rounded-2xl ring-1 ring-emerald-200 @3xl:block print:!block">
          <table className="w-full table-fixed border-collapse text-[14.5px]">
            <caption className="sr-only">{t("sheet.title")}</caption>
            <colgroup>
              <col className="w-[3rem]" />
              <col className="w-[11.5rem]" />
              <col />
              <col />
              <col />
              <col />
              <col />
              {showHapta && <col />}
              <col className="w-[9.5rem]" />
            </colgroup>
            <thead className="text-[13px] leading-tight">
              <tr data-row className="bg-emerald-50 text-emerald-900">
                <th scope="col" rowSpan={2} className="px-2 py-2.5 text-center font-semibold">{t("sheet.colNo")}</th>
                <th scope="col" rowSpan={2} className="px-2 py-2.5 text-left font-semibold">{t("sheet.colName")}</th>
                <th scope="col" rowSpan={2} className="px-2 py-2.5 text-center font-semibold">{t("sheet.colSavings")}</th>
                <th scope="col" rowSpan={2} className="px-2 py-2.5 text-center font-semibold">{t("sheet.colUpad")}</th>
                <th scope="colgroup" colSpan={3} className="bg-amber-50 px-2 pt-2.5 pb-1 text-center font-bold text-amber-950">{t("sheet.intGroup")}</th>
                {showHapta && <th scope="col" rowSpan={2} className="px-2 py-2.5 text-center font-semibold">{t("sheet.colHapta")}</th>}
                <th scope="col" rowSpan={2} className="px-2 py-2.5 text-center font-semibold">{t("sheet.colNet")}</th>
              </tr>
              <tr className="bg-amber-50 text-amber-900">
                <th scope="col" className="px-1.5 pb-2.5 text-center font-medium">{t("sheet.subPrev")}</th>
                <th scope="col" className="px-1.5 pb-2.5 text-center font-medium">{t("sheet.subMonth")}</th>
                <th scope="col" className="px-1.5 pb-2.5 text-center font-medium">{t("sheet.subPaid")}</th>
              </tr>
            </thead>
            <tbody>
              {s.rows.length === 0 && (
                <tr data-row>
                  <td colSpan={showHapta ? 9 : 8} className="py-8 text-center text-zinc-500">
                    {t("sheet.none")}
                  </td>
                </tr>
              )}
              {s.rows.map((r, i) => {
                return (
                  <tr key={r.memberId} data-row className={cn("border-t border-zinc-100", i % 2 === 1 && "bg-zinc-50/60")}>
                    <td className={cn(td, "text-[13px] text-zinc-500 tabular-nums")}>{r.membershipNumber.replace(/^M0*/, "")}</td>
                    <th scope="row" className={cn(td, "text-left font-semibold")}>
                      <span className="inline-flex max-w-full items-center gap-2">
                        <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold", AVATAR[i % AVATAR.length])}>{r.name.slice(0, 1)}</span>
                        <span className="truncate">{r.name}</span>
                        {r.shares > 1 && <span className="shrink-0 rounded-md bg-violet-100 px-1.5 text-[13px] font-semibold text-violet-800">{t("sheet.sharesX", { n: r.shares })}</span>}
                      </span>
                    </th>
                    <td className={td}>{amount(r.savingsPaise)}</td>
                    <td className={td}>{r.upadPaise ? <span className="rounded-lg bg-orange-50 px-2 py-0.5 font-semibold whitespace-nowrap text-orange-800 tabular-nums ring-1 ring-orange-200">{money.short(r.upadPaise)}</span> : nil}</td>
                    <td className={cn(td, "bg-amber-50/30")}>{r.interestPrevDuePaise ? <span className="rounded-lg px-1.5 py-0.5 font-semibold whitespace-nowrap tabular-nums ring-1 bg-rose-50 text-rose-700 ring-rose-200">{money.short(r.interestPrevDuePaise)}</span> : nil}</td>
                    <td className={cn(td, "bg-amber-50/30")}>{r.interestMonthDuePaise ? <span className="rounded-lg px-1.5 py-0.5 font-semibold whitespace-nowrap tabular-nums ring-1 bg-amber-50 text-amber-800 ring-amber-200">{money.short(r.interestMonthDuePaise)}</span> : nil}</td>
                    <td className={cn(td, "bg-amber-50/30")}>{r.interestPaidMonthPaise ? <span className="rounded-lg px-1.5 py-0.5 font-semibold whitespace-nowrap tabular-nums ring-1 bg-emerald-50 text-emerald-800 ring-emerald-200">{money.short(r.interestPaidMonthPaise)}</span> : nil}</td>
                    {showHapta && <td className={td}>{amount(r.haptaDuePaise, "font-semibold text-rose-600")}</td>}
                    <td className={cn(td, "px-2")}>
                      <span className={cn("inline-block rounded-full px-2.5 py-1 text-[14px] font-bold whitespace-nowrap tabular-nums", r.netPaise < 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-900")}>{money.short(r.netPaise)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr data-row className="bg-emerald-50 text-[0.9375rem] font-bold text-emerald-950">
                <td className={td} />
                <td className={cn(td, "text-left")}>{t("sheet.total")}</td>
                <td className={cn(td, "tabular-nums")}>{money.short(s.totals.savingsPaise)}</td>
                <td className={cn(td, "tabular-nums")}>{money.short(s.totals.upadPaise)}</td>
                <td className={cn(td, "tabular-nums text-rose-700")}>{money.short(s.totals.interestPrevDuePaise)}</td>
                <td className={cn(td, "tabular-nums text-amber-800")}>{money.short(s.totals.interestMonthDuePaise)}</td>
                <td className={cn(td, "tabular-nums text-emerald-800")}>{money.short(s.totals.interestPaidMonthPaise)}</td>
                {showHapta && <td className={cn(td, "tabular-nums text-rose-600")}>{money.short(s.totals.haptaDuePaise)}</td>}
                <td className={cn(td, "tabular-nums")}>{money.short(s.netTotalPaise)}</td>
              </tr>
            </tfoot>
          </table>
          </div>

          <footer data-row className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-zinc-600">
            <span>
              {t("sheet.legendNet")} · <span className="text-rose-700">{t("sheet.legendRed")}</span>
            </span>
            <span className="font-semibold" style={{ color: GREEN }}>
              MandalHisab
            </span>
          </footer>
          </div>
        </article>
      </div>
    </div>
  );
}
