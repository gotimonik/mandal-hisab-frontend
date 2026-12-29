import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { KeepScrollLink, RestoreScroll } from "@/components/app/keep-scroll";
import { SectionTitle } from "@/components/app/bits";
import type { MoneyFmt } from "@/lib/currency";
import type { MonthHistory } from "@/lib/types";
import { monthName, type Lang, type T } from "@/i18n/core";
import { cn } from "@/lib/utils";

const RANGES = [3, 6, 12, 24];

/** The months before: due, paid and pending in each (tap one to open it), then every member against every month. */
export function MonthHistorySection({ orgId, history, month, months, t, lang, money }: { orgId: string; history: MonthHistory; month: string; months: number; t: T; lang: Lang; money: MoneyFmt }) {
  const base = `/org/${orgId}/monthly/report`;
  const name = (m: string) => monthName(lang, m, "short");
  const members = history.members.filter((x) => x.duePaise > 0);
  const amount = (label: string, v: number, look?: string) => (
    <span className="min-w-0">
      <span className="block truncate text-[11px] text-muted-foreground">{label}</span>
      <span className={cn("block text-sm font-semibold tabular-nums", v === 0 ? "text-muted-foreground" : look)}>{money.short(v)}</span>
    </span>
  );
  return (
    <section className="mb-6" aria-label={t("mreport.histTitle")}>
      <RestoreScroll />
      <SectionTitle
        action={
          <span className="no-print flex gap-0.5 rounded-xl bg-muted p-0.5 text-xs font-semibold">
            {RANGES.map((n) => (
              <KeepScrollLink key={n} href={`${base}?month=${month}&months=${n}`} aria-label={t("mreport.lastN", { n })} aria-current={n === months ? "true" : undefined} className={cn("flex min-h-8 min-w-9 items-center justify-center rounded-lg px-2", n === months ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
                {n}
              </KeepScrollLink>
            ))}
          </span>
        }
      >
        {t("mreport.histTitle")}
      </SectionTitle>
      <p className="-mt-1 mb-2 px-0.5 text-sm text-muted-foreground">{t("mreport.histDesc")}</p>
      <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
        {history.months.map((x) => (
          <li key={x.month}>
            <Link href={`${base}?month=${x.month}&months=${months}`} aria-current={x.month === month ? "true" : undefined} className={cn("flex items-center gap-2 px-3.5 py-3 active:bg-muted", x.month === month && "bg-secondary/60")}>
              <span className="grid min-w-0 flex-1 grid-cols-3 gap-x-2 gap-y-1.5 md:grid-cols-6 md:items-center">
                <span className="col-span-3 flex items-baseline justify-between gap-2 md:col-span-1">
                  <b>{name(x.month)}</b>
                  {/* what is left of that month's end figure today */}
                  {x.pendingNowPaise !== x.pendingAtEndPaise && (
                    <span className={cn("text-xs font-semibold md:hidden", x.pendingNowPaise > 0 ? "text-destructive" : "text-success")}>{x.pendingNowPaise > 0 ? t("mreport.pendingX", { amount: money.short(x.pendingNowPaise) }) : t("mreport.paidLater")}</span>
                  )}
                </span>
                {amount(t("mreport.hDue"), x.duePaise)}
                {amount(t("mreport.hPaid"), x.paidForMonthPaise, "text-success")}
                <span className="hidden md:block">{amount(t("mreport.hOld"), x.oldCollectedPaise, "text-success")}</span>
                {amount(t("mreport.hEnd"), x.pendingAtEndPaise, "text-destructive")}
                <span className="hidden md:block">{amount(t("mreport.hNow"), x.pendingNowPaise, "text-destructive")}</span>
                {x.oldCollectedPaise > 0 && (
                  <span className="col-span-3 text-xs text-muted-foreground md:hidden">
                    {t("mreport.pOld")} <b className="text-success tabular-nums">{money.short(x.oldCollectedPaise)}</b>
                  </span>
                )}
              </span>
              <ChevronRight className="no-print size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>

      {members.length > 0 && (
        <>
          <SectionTitle className="mt-5">{t("mreport.matrixTitle")}</SectionTitle>
          <p className="-mt-1 mb-2 px-0.5 text-sm text-muted-foreground">{t("mreport.matrixDesc")}</p>
          <div className="overflow-x-auto overscroll-x-contain rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th scope="col" className="sticky left-0 z-10 border-r border-b bg-card px-3 py-2.5 text-left font-semibold">
                    {t("mreport.member")}
                  </th>
                  <th scope="col" className="border-b px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    {t("mreport.hNow")}
                  </th>
                  {history.months.map((x) => (
                    <th key={x.month} scope="col" className="border-b px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                      {name(x.month)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {members.map((x) => (
                  <tr key={x.memberId} className="[&>*]:border-b last:[&>*]:border-b-0">
                    <th scope="row" className="sticky left-0 z-10 max-w-32 border-r bg-card px-3 py-2.5 text-left font-semibold md:max-w-none">
                      <Link href={`/org/${orgId}/members/${x.memberId}`} className="block truncate">
                        {x.name}
                      </Link>
                    </th>
                    <td className={cn("px-3 text-right font-bold tabular-nums", x.pendingPaise > 0 ? "text-destructive" : "text-muted-foreground")}>{x.pendingPaise > 0 ? money.short(x.pendingPaise) : "—"}</td>
                    {x.months.map((c) => (
                      <td key={c.month} className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                        {c.duePaise === 0 ? (
                          <span className="text-muted-foreground/50">—</span>
                        ) : c.pendingPaise === 0 ? (
                          <span className="inline-flex items-center gap-1 text-success">
                            <Check className="size-3.5" strokeWidth={3} aria-label={t("mreport.allClear")} />
                            {money.short(c.paidPaise)}
                          </span>
                        ) : (
                          <span className="font-semibold text-destructive">
                            {money.short(c.pendingPaise)}
                            {c.paidPaise > 0 && <span className="block text-[11px] font-normal text-muted-foreground">{t("mreport.part")} {money.short(c.paidPaise)}</span>}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
