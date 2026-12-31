import type { ReactNode } from "react";
import { api, qs } from "@/lib/server/api";
import { can, getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { FormNote } from "@/components/app/form-bits";
import { ShareDocument } from "@/components/app/share-document";
import { PrintButton } from "@/components/app/print-button";
import { OrgLogo } from "@/components/app/org-logo";
import { formatDate, todayISO } from "@/lib/format";
import { methodLabel } from "@/i18n/labels";
import { monthName } from "@/i18n/core";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { DayPicker } from "@/features/meetings/day-picker";

export const metadata = { title: "Meeting day sheet" };

interface DaySheet {
  mandal: string;
  date: string;
  isToday: boolean;
  totals: { inPaise: number; upadPaise: number; expensePaise: number; withdrawalPaise: number; outPaise: number; netPaise: number };
  byMethod: { method: string; amountPaise: number }[];
  paid: { memberId: string | null; name: string; amountPaise: number; methods: string[]; receipts: string[]; lines: { description: string; amountPaise: number }[] }[];
  upads: { number: string; memberId: string; name: string; amountPaise: number; monthlyRate: string }[];
  expenses: { description: string; amountPaise: number; method: string }[];
  withdrawals: { number: string; memberId: string; name: string; amountPaise: number }[];
  cash: { totalPaise: number; accounts: { name: string; type: string; balancePaise: number }[] };
  owing: { month: string; totalPaise: number; rows: { memberId: string; name: string; haptaPaise: number; upadPaise: number; totalPaise: number }[] } | null;
}

function Section({ title, total, tone, children }: { title: string; total?: string; tone: string; children: ReactNode }) {
  return (
    <section data-row className="mt-5 overflow-hidden rounded-2xl ring-1 ring-zinc-200">
      <header className={cn("flex items-center justify-between gap-3 px-4 py-2.5 text-[0.9375rem] font-bold", tone)}>
        <span>{title}</span>
        {total !== undefined && <span className="tabular-nums">{total}</span>}
      </header>
      {children}
    </section>
  );
}
function Empty({ text }: { text: string }) {
  return <p className="px-4 py-3 text-[14px] text-zinc-500">{text}</p>;
}
function Row({ left, sub, right, className }: { left: ReactNode; sub?: ReactNode; right: ReactNode; className?: string }) {
  return (
    <li data-row className={cn("flex items-center justify-between gap-3 px-4 py-2.5", className)}>
      <span className="min-w-0">
        <span className="block truncate text-[14.5px] font-semibold">{left}</span>
        {sub && <span className="block text-[12.5px] text-zinc-500">{sub}</span>}
      </span>
      <span className="shrink-0 text-[14.5px] font-bold tabular-nums">{right}</span>
    </li>
  );
}

/**
 * Meeting day sheet: the whole day's hisab on one page — who paid, upads given, money paid out,
 * cash in hand at the end of the day and who still has to pay this month — to print or share in
 * the members' WhatsApp group at the end of the meeting.
 */
export default async function DaySheetPage({ params, searchParams }: PageProps<"/org/[orgId]/meetings/day-sheet">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const [org, { t, lang }] = await Promise.all([getOrg(orgId), getT()]);
  if (!can(org, "payments.view")) {
    return (
      <div className="max-w-2xl">
        <PageHeader title={t("dsheet.title")} />
        <FormNote tone="warn">{t("dsheet.notAllowed")}</FormNote>
      </div>
    );
  }
  const want = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const [s, money] = await Promise.all([api<DaySheet>(`/orgs/${orgId}/meeting-sheet${qs({ date: want })}`), getMoney(orgId)]);
  const date = formatDate(s.date);
  const tot = s.totals;

  const tiles = [
    { label: t("dsheet.in"), value: tot.inPaise, cls: "text-emerald-700" },
    { label: t("dsheet.out"), value: tot.outPaise, cls: "text-rose-700" },
    { label: t("dsheet.cash"), value: s.cash.totalPaise, cls: "text-indigo-800" },
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t("dsheet.title")}
        description={t("dsheet.desc")}
        actions={
          <div className="no-print flex gap-2">
            <ShareDocument targetId="day-sheet" paged fileName={`${s.mandal} ${s.date}`} title={`${s.mandal} — ${date}`} text={t("dsheet.shareText", { mandal: s.mandal, date })} path={`/org/${orgId}/meetings/day-sheet?date=${s.date}`} />
            <PrintButton />
          </div>
        }
      />
      <DayPicker base={`/org/${orgId}/meetings/day-sheet`} date={s.date} max={todayISO(org.settings.timezone)} label={t("dsheet.pick")} />

      <article id="day-sheet" className="w-full rounded-3xl bg-white text-zinc-900 shadow-card ring-1 ring-zinc-200 print:rounded-none print:shadow-none print:ring-0">
        <div className="px-4 py-5 sm:px-7 sm:py-6 print:p-0">
          <header data-row className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-r from-indigo-50 via-violet-50 to-white px-4 py-4 ring-1 ring-indigo-100">
            <OrgLogo logoUrl={org.logoUrl} className="size-12 rounded-full shadow-sm ring-2 ring-white">
              <span className="flex size-12 items-center justify-center rounded-full bg-indigo-700 text-2xl font-bold text-white">{s.mandal.slice(0, 1)}</span>
            </OrgLogo>
            <div className="min-w-0">
              <h2 className="truncate text-[1.3125rem] leading-tight font-bold text-indigo-900">{s.mandal}</h2>
              <p className="text-[0.9375rem] text-zinc-600">
                <b className="font-semibold text-zinc-800">{t("dsheet.heading")}</b> · {date}
              </p>
            </div>
          </header>

          <div data-row className="mt-4 grid grid-cols-3 gap-2">
            {tiles.map((x) => (
              <div key={x.label} className="rounded-2xl bg-zinc-50 px-3 py-3 text-center ring-1 ring-zinc-200">
                <p className="text-[12.5px] text-zinc-500">{x.label}</p>
                <p className={cn("text-[1.1875rem] font-extrabold tabular-nums sm:text-[1.375rem]", x.cls)}>{money.short(x.value)}</p>
              </div>
            ))}
          </div>
          {s.byMethod.length > 0 && (
            <p data-row className="mt-2 text-center text-[13px] text-zinc-600">
              {s.byMethod.map((m) => `${methodLabel(t, m.method)} ${money.short(m.amountPaise)}`).join(" · ")}
            </p>
          )}

          <Section title={t("dsheet.paid", { n: s.paid.length })} total={money.short(tot.inPaise)} tone="bg-emerald-50 text-emerald-900">
            {s.paid.length === 0 ? (
              <Empty text={t("dsheet.paidNone")} />
            ) : (
              <ul className="divide-y divide-zinc-100">
                {s.paid.map((p, i) => (
                  <Row key={`${p.memberId}-${i}`} left={`${i + 1}. ${p.name}`} sub={[p.lines.map((l) => `${l.description} ${money.short(l.amountPaise)}`).join(" · "), p.methods.map((m) => methodLabel(t, m)).join(", ")].filter(Boolean).join(" — ")} right={<span className="text-emerald-700">{money.short(p.amountPaise)}</span>} />
                ))}
              </ul>
            )}
          </Section>

          <Section title={t("dsheet.upads", { n: s.upads.length })} total={money.short(tot.upadPaise)} tone="bg-amber-50 text-amber-900">
            {s.upads.length === 0 ? (
              <Empty text={t("dsheet.upadsNone")} />
            ) : (
              <ul className="divide-y divide-zinc-100">
                {s.upads.map((u) => (
                  <Row key={u.number} left={u.name} sub={`${u.number} · ${t("dsheet.rate", { rate: u.monthlyRate })}`} right={<span className="text-amber-800">{money.short(u.amountPaise)}</span>} />
                ))}
              </ul>
            )}
          </Section>

          {(s.expenses.length > 0 || s.withdrawals.length > 0) && (
            <Section title={t("dsheet.paidOut")} total={money.short(tot.expensePaise + tot.withdrawalPaise)} tone="bg-rose-50 text-rose-900">
              <ul className="divide-y divide-zinc-100">
                {s.withdrawals.map((w) => (
                  <Row key={w.number} left={w.name} sub={t("dsheet.withdrawal")} right={<span className="text-rose-700">{money.short(w.amountPaise)}</span>} />
                ))}
                {s.expenses.map((e, i) => (
                  <Row key={i} left={e.description} sub={`${t("dsheet.expense")} · ${methodLabel(t, e.method)}`} right={<span className="text-rose-700">{money.short(e.amountPaise)}</span>} />
                ))}
              </ul>
            </Section>
          )}

          <Section title={t("dsheet.cashTitle", { date })} total={money.short(s.cash.totalPaise)} tone="bg-indigo-50 text-indigo-950">
            <ul className="divide-y divide-zinc-100">
              {s.cash.accounts.map((a) => (
                <Row key={a.name} left={a.name} right={money.short(a.balancePaise)} />
              ))}
              <Row left={t("dsheet.dayNet")} sub={t("dsheet.dayNetHint")} right={<span className={tot.netPaise >= 0 ? "text-emerald-700" : "text-rose-700"}>{(tot.netPaise >= 0 ? "+" : "−") + money.short(Math.abs(tot.netPaise))}</span>} className="bg-zinc-50" />
            </ul>
          </Section>

          {s.owing && (
            <Section title={t("dsheet.owing", { month: monthName(lang, s.owing.month), n: s.owing.rows.length })} total={money.short(s.owing.totalPaise)} tone="bg-violet-50 text-violet-950">
              {s.owing.rows.length === 0 ? (
                <Empty text={t("dsheet.owingNone")} />
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {s.owing.rows.map((r, i) => (
                    <Row
                      key={r.memberId}
                      left={`${i + 1}. ${r.name}`}
                      sub={[r.haptaPaise > 0 && `${t("dsheet.hapta")} ${money.short(r.haptaPaise)}`, r.upadPaise > 0 && `${t("dsheet.upad")} ${money.short(r.upadPaise)}`].filter(Boolean).join(" · ")}
                      right={<span className="text-violet-800">{money.short(r.totalPaise)}</span>}
                    />
                  ))}
                </ul>
              )}
            </Section>
          )}

          <footer data-row className="mt-5 flex flex-wrap items-end justify-between gap-3 text-[12.5px] text-zinc-600">
            <p>{s.isToday ? t("dsheet.noteToday") : t("dsheet.notePast")}</p>
            <span className="font-semibold text-indigo-800">MandalHisab</span>
          </footer>
        </div>
      </article>
    </div>
  );
}
