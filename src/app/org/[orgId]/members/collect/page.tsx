import type { ReactNode } from "react";
import { api, qs } from "@/lib/server/api";
import { can, getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { ShareDocument } from "@/components/app/share-document";
import { PrintButton } from "@/components/app/print-button";
import { OrgLogo } from "@/components/app/org-logo";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { monthName as monthNameL } from "@/i18n/core";
import { CollectMonthSelect } from "@/features/monthly/collect-month-select";
import { getRoutine } from "@/features/monthly/routine";
import { WhatsAppReminders } from "@/features/members/whatsapp-reminders";

export const metadata = { title: "Collection sheet" };

interface Row {
  memberId: string;
  membershipNumber: string;
  name: string;
  phone: string | null;
  shares: number;
  haptaPaise: number;
  interestPaise: number;
  installmentPaise: number;
  haptaEarlierPaise: number;
  interestEarlierPaise: number;
  installmentEarlierPaise: number;
  earlierPaise: number;
  advanceUsedPaise: number;
  totalPaise: number;
  haptaMonths: { month: string; paise: number }[];
  interestMonths: { month: string; paise: number }[];
}

interface CollectionSheet {
  mandal: string;
  asOf: string;
  month: string;
  currentMonth: string;
  months: string[];
  haptaDueDay: number | null;
  upadDueDay: number;
  hasInstallments: boolean;
  members: number;
  toCollectCount: number;
  rows: Row[];
  totals: Omit<Row, "memberId" | "membershipNumber" | "name" | "phone" | "haptaMonths" | "interestMonths">;
}

/** the sheet's colour: a calm indigo (the hisab sheet is green, so the two aren't mixed up); red for old dues */
const INK = "#3730a3";
const AVATAR = ["bg-indigo-100 text-indigo-800", "bg-sky-100 text-sky-800", "bg-amber-100 text-amber-900", "bg-violet-100 text-violet-800", "bg-rose-100 text-rose-800", "bg-teal-100 text-teal-800"];
/** the sheet is drawn this wide when shared, whatever the screen */
const SHEET_WIDTH = 960;

/**
 * Collection sheet: what each member has to pay in an upcoming month (default next month) —
 * that month's hapta, upad interest and upad installment, plus whatever is still unpaid from
 * before — to share in the members' group as a photo or PDF.
 */
export default async function CollectionSheetPage({ params, searchParams }: PageProps<"/org/[orgId]/members/collect">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const want = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : undefined;
  const openOne = sp.wa1 === "1";
  const [org, s, money, { t, lang }, routine] = await Promise.all([getOrg(orgId), api<CollectionSheet>(`/orgs/${orgId}/collection-sheet${qs({ month: want })}`), getMoney(orgId), getT(), getRoutine(orgId)]); // routine: who was reminded, and when
  const monthName = (x: string) => monthNameL(lang, x);
  const month = monthName(s.month);
  const date = formatDate(s.asOf);
  const tot = s.totals;
  const showInst = s.hasInstallments;
  const nil = <span className="text-zinc-400" aria-label="0">—</span>;
  const amount = (p: number, className?: string) => (p ? <span className={cn("whitespace-nowrap tabular-nums", className)}>{money.short(p)}</span> : nil);
  const earlierParts = (r: Pick<Row, "haptaEarlierPaise" | "interestEarlierPaise" | "installmentEarlierPaise">) =>
    [
      [t("collectSheet.earlierHapta"), r.haptaEarlierPaise],
      [t("collectSheet.earlierInterest"), r.interestEarlierPaise],
      [t("collectSheet.earlierInstallment"), r.installmentEarlierPaise],
    ]
      .filter(([, v]) => (v as number) > 0)
      .map(([l, v]) => `${l} ${money.short(v as number)}`)
      .join(" · ");
  const parts: { value: number; label: string; dot: string; sub?: string }[] = [
    { value: tot.haptaPaise, label: t("collectSheet.kpiHapta", { month }), dot: "bg-indigo-500" },
    { value: tot.interestPaise, label: t("collectSheet.kpiInterest", { month }), dot: "bg-amber-500" },
    ...(showInst ? [{ value: tot.installmentPaise, label: t("collectSheet.kpiInstallment", { month }), dot: "bg-orange-500" }] : []),
    { value: tot.earlierPaise, label: t("collectSheet.kpiEarlier"), dot: "bg-rose-500", sub: tot.earlierPaise ? earlierParts(tot) : undefined },
  ];
  const td = "px-1.5 py-3 text-center";
  const cols = 6 + (showInst ? 1 : 0);

  /** a phone: one card per member instead of the wide table (not printed, never in the shared copy) */
  const memberCards = () => {
    const cell = (label: string, value: ReactNode) => (
      <div className="min-w-0">
        <dt className="text-[11.5px] text-zinc-500">{label}</dt>
        <dd className="text-[14px]">{value}</dd>
      </div>
    );
    return (
      <ul className="mt-6 flex flex-col gap-2.5 @3xl:hidden print:!hidden" aria-label={t("collectSheet.title")}>
        {s.rows.length === 0 && <li className="rounded-2xl py-8 text-center text-zinc-500 ring-1 ring-zinc-200">{t("collectSheet.none")}</li>}
        {s.rows.map((r, i) => (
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
                <span className="block text-[11px] text-zinc-500">{t("collectSheet.colTotal")}</span>
                {r.totalPaise ? (
                  <span className="inline-block rounded-full bg-indigo-100 px-2.5 py-0.5 text-[14px] font-bold whitespace-nowrap text-indigo-900 tabular-nums">{money.short(r.totalPaise)}</span>
                ) : (
                  <span className="text-[12.5px] text-emerald-700">{t("collectSheet.nothing")}</span>
                )}
              </span>
            </div>
            {r.totalPaise > 0 && (
              <dl className={cn("mt-2.5 grid gap-x-3 gap-y-2 border-t border-zinc-100 pt-2.5", showInst ? "grid-cols-4" : "grid-cols-3")}>
                {cell(t("collectSheet.colHapta"), amount(r.haptaPaise, "font-semibold"))}
                {cell(t("collectSheet.colInterest"), amount(r.interestPaise, "font-semibold text-amber-800"))}
                {showInst && cell(t("collectSheet.colInstallment"), amount(r.installmentPaise, "font-semibold text-orange-800"))}
                {cell(t("collectSheet.colEarlier"), amount(r.earlierPaise, "font-semibold text-rose-600"))}
              </dl>
            )}
            {r.earlierPaise > 0 && <p className="mt-1.5 text-[12px] text-rose-700">{earlierParts(r)}</p>}
            {r.advanceUsedPaise > 0 && <p className="mt-1 text-[12px] text-zinc-500">{t("collectSheet.advance", { amount: money.short(r.advanceUsedPaise) })}</p>}
          </li>
        ))}
        <li className="rounded-2xl bg-indigo-50 p-3 text-indigo-950 ring-1 ring-indigo-200">
          <div className="flex items-center justify-between gap-2">
            <b className="text-[0.9375rem]">{t("collectSheet.total")}</b>
            <span className="font-bold tabular-nums">{money.short(tot.totalPaise)}</span>
          </div>
          <dl className={cn("mt-2 grid gap-x-3 gap-y-2 border-t border-indigo-100 pt-2 font-semibold tabular-nums", showInst ? "grid-cols-4" : "grid-cols-3")}>
            {cell(t("collectSheet.colHapta"), money.short(tot.haptaPaise))}
            {cell(t("collectSheet.colInterest"), <span className="text-amber-800">{money.short(tot.interestPaise)}</span>)}
            {showInst && cell(t("collectSheet.colInstallment"), <span className="text-orange-800">{money.short(tot.installmentPaise)}</span>)}
            {cell(t("collectSheet.colEarlier"), <span className="text-rose-600">{money.short(tot.earlierPaise)}</span>)}
          </dl>
        </li>
      </ul>
    );
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={t("collectSheet.title")}
        description={t("collectSheet.desc")}
        actions={
          <div className="no-print flex gap-2">
            <ShareDocument
              targetId="collect-sheet"
              paged
              pageWidth={SHEET_WIDTH}
              fileName={`${s.mandal} collection ${s.month}`}
              title={`${s.mandal} — ${t("collectSheet.forMonth", { month })}`}
              text={t("collectSheet.shareText", { mandal: s.mandal, month })}
              path={`/org/${orgId}/members/collect?month=${s.month}`}
            />
            <PrintButton />
          </div>
        }
      />

      {/* which month: this month and the next twelve */}
      <CollectMonthSelect
        base={`/org/${orgId}/members/collect`}
        month={s.month}
        label={t("collectSheet.pickMonth")}
        options={s.months.map((m) => ({ value: m, label: m === s.currentMonth ? `${monthName(m)} · ${t("collectSheet.thisMonth")}` : monthName(m) }))}
      />

      {/* WhatsApp: the whole list for the group, or each member's own message */}
      {can(org, "payments.record") && (
        <WhatsAppReminders orgId={orgId} rows={s.rows} reminded={routine?.reminded} openOne={openOne} ctx={{ mandal: s.mandal, month: s.month, haptaDueDay: s.haptaDueDay, upadDueDay: s.upadDueDay, asOf: s.asOf }} />
      )}

      <div className="pb-2">
        <article id="collect-sheet" className="@container w-full rounded-3xl bg-white text-zinc-900 shadow-card ring-1 ring-zinc-200 print:rounded-none print:shadow-none print:ring-0">
          <div className="px-4 py-5 @3xl:px-8 @3xl:py-7 print:p-0">
            {/* the Mandal and the month */}
            <header data-row className="-mx-1 -mt-1 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-indigo-50 via-sky-50 to-white px-4 py-4 ring-1 ring-indigo-100 @3xl:-mx-3 @3xl:-mt-2 @3xl:flex-nowrap @3xl:gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <OrgLogo logoUrl={org.logoUrl} className="size-12 rounded-full shadow-sm ring-2 ring-white @3xl:size-14">
                  <span className="flex size-12 items-center justify-center rounded-full text-2xl font-bold text-white @3xl:size-14" style={{ backgroundColor: INK }}>
                    {s.mandal.slice(0, 1)}
                  </span>
                </OrgLogo>
                <div className="min-w-0">
                  <h2 className="truncate text-[1.3125rem] leading-tight font-bold @3xl:text-[1.625rem]" style={{ color: INK }}>
                    {s.mandal}
                  </h2>
                  <p className="text-[0.9375rem] text-zinc-600">
                    <b className="font-semibold text-zinc-800">{t("collectSheet.forMonth", { month })}</b> · {t("collectSheet.asOf", { date })}
                  </p>
                </div>
              </div>
              <p className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[14px] font-medium text-indigo-800 shadow-sm ring-1 ring-indigo-100">{t("collectSheet.members", { n: s.members, count: s.toCollectCount })}</p>
            </header>

            {/* the total, and what it's made of */}
            <section data-row aria-label={t("collectSheet.kpiTotal")} className="flex flex-col overflow-hidden rounded-2xl ring-1 ring-zinc-200 @2xl:flex-row">
              <div className="flex shrink-0 flex-col justify-center gap-1 px-5 py-5 text-white @2xl:w-64" style={{ backgroundImage: "linear-gradient(135deg, #4338ca 0%, #1e40af 100%)" }}>
                <p className="text-[14px] text-white/85">{t("collectSheet.kpiTotal")}</p>
                <p className="text-[1.875rem] leading-tight font-extrabold tabular-nums @2xl:text-[2.125rem]">{money.short(tot.totalPaise)}</p>
                <p className="text-[13.5px] text-white/85">{t("collectSheet.forMonth", { month })}</p>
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
                    <span>{t("collectSheet.total")}</span>
                    <span className="tabular-nums">{money.short(tot.totalPaise)}</span>
                  </li>
                </ul>
                {(s.haptaDueDay || tot.interestPaise > 0) && <p className="mt-0.5 text-[12.5px] text-zinc-500">{t("collectSheet.dueDays", { h: s.haptaDueDay ?? "—", u: s.upadDueDay })}</p>}
              </div>
            </section>

            {/* every member */}
            {memberCards()}
            <div className="mt-6 hidden overflow-hidden rounded-2xl ring-1 ring-indigo-200 @3xl:block print:!block">
              <table className="w-full table-fixed border-collapse text-[14.5px]">
                <caption className="sr-only">{t("collectSheet.forMonth", { month })}</caption>
                <colgroup>
                  <col className="w-[3rem]" />
                  <col className="w-[12rem]" />
                  <col />
                  <col />
                  {showInst && <col />}
                  <col className="w-[11rem]" />
                  <col className="w-[7.4rem]" />
                </colgroup>
                <thead className="text-[13px] leading-tight">
                  <tr data-row className="bg-indigo-50 text-indigo-900">
                    <th scope="col" className="px-2 py-2.5 text-center font-semibold">{t("sheet.colNo")}</th>
                    <th scope="col" className="px-2 py-2.5 text-left font-semibold">{t("sheet.colName")}</th>
                    <th scope="col" className="px-2 py-2.5 text-center font-semibold">{t("collectSheet.colHapta")}</th>
                    <th scope="col" className="px-2 py-2.5 text-center font-semibold">{t("collectSheet.colInterest")}</th>
                    {showInst && <th scope="col" className="px-2 py-2.5 text-center font-semibold">{t("collectSheet.colInstallment")}</th>}
                    <th scope="col" className="px-2 py-2.5 text-center font-semibold">{t("collectSheet.colEarlier")}</th>
                    <th scope="col" className="px-2 py-2.5 text-center font-semibold">{t("collectSheet.colTotal")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.length === 0 && (
                    <tr data-row>
                      <td colSpan={cols} className="py-8 text-center text-zinc-500">
                        {t("collectSheet.none")}
                      </td>
                    </tr>
                  )}
                  {s.rows.map((r, i) => (
                    <tr key={r.memberId} data-row className={cn("border-t border-zinc-100", i % 2 === 1 && "bg-zinc-50/60")}>
                      <td className={cn(td, "text-[13px] text-zinc-500 tabular-nums")}>{r.membershipNumber.replace(/^M0*/, "")}</td>
                      <th scope="row" className={cn(td, "text-left font-semibold")}>
                        <span className="inline-flex max-w-full items-center gap-2">
                          <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold", AVATAR[i % AVATAR.length])}>{r.name.slice(0, 1)}</span>
                          <span className="truncate">{r.name}</span>
                          {r.shares > 1 && <span className="shrink-0 rounded-md bg-violet-100 px-1.5 text-[13px] font-semibold text-violet-800">{t("sheet.sharesX", { n: r.shares })}</span>}
                        </span>
                        {r.advanceUsedPaise > 0 && <span className="mt-0.5 block pl-9 text-[11.5px] font-normal text-zinc-500">{t("collectSheet.advance", { amount: money.short(r.advanceUsedPaise) })}</span>}
                      </th>
                      <td className={td}>{amount(r.haptaPaise)}</td>
                      <td className={td}>{amount(r.interestPaise, "font-semibold text-amber-800")}</td>
                      {showInst && <td className={td}>{amount(r.installmentPaise, "font-semibold text-orange-800")}</td>}
                      <td className={td}>
                        {r.earlierPaise ? (
                          <>
                            <span className="rounded-lg bg-rose-50 px-1.5 py-0.5 font-semibold whitespace-nowrap text-rose-700 tabular-nums ring-1 ring-rose-200">{money.short(r.earlierPaise)}</span>
                            <span className="mt-1 block text-[11.5px] leading-snug text-zinc-500">{earlierParts(r)}</span>
                          </>
                        ) : (
                          nil
                        )}
                      </td>
                      <td className={td}>
                        {r.totalPaise ? <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-[14.5px] font-bold whitespace-nowrap text-indigo-900 tabular-nums">{money.short(r.totalPaise)}</span> : <span className="text-[13px] text-emerald-700">{t("collectSheet.nothing")}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr data-row className="bg-indigo-50 text-[0.9375rem] font-bold text-indigo-950">
                    <td className={td} />
                    <td className={cn(td, "text-left")}>{t("collectSheet.total")}</td>
                    <td className={cn(td, "tabular-nums")}>{money.short(tot.haptaPaise)}</td>
                    <td className={cn(td, "tabular-nums text-amber-800")}>{money.short(tot.interestPaise)}</td>
                    {showInst && <td className={cn(td, "tabular-nums text-orange-800")}>{money.short(tot.installmentPaise)}</td>}
                    <td className={cn(td, "tabular-nums text-rose-700")}>{money.short(tot.earlierPaise)}</td>
                    <td className={cn(td, "tabular-nums")}>{money.short(tot.totalPaise)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <footer data-row className="mt-5 flex flex-wrap items-end justify-between gap-3 text-[12.5px] text-zinc-600">
              <p className="max-w-[46rem]">{t("collectSheet.note", { date, month })}</p>
              <span className="font-semibold" style={{ color: INK }}>
                MandalHisab
              </span>
            </footer>
          </div>
        </article>
      </div>
    </div>
  );
}
