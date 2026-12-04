import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, HandCoins, Lock, PiggyBank, ReceiptText } from "lucide-react";
import { api } from "@/lib/server/api";
import { moneyFmt } from "@/lib/currency";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/dicts";
import { isLang, monthName, type Key, type Lang } from "@/i18n/core";

export const metadata: Metadata = { title: "Hisab", robots: { index: false, follow: false } };

interface MemberHisab {
  asOf: string;
  mandal: { name: string; city: string | null; logoUrl: string | null; currency: string; contactPhone: string | null };
  member: { name: string; membershipNumber: string; shares: number; status: string; joiningDate: string };
  savingsPaise: number;
  haptaPerMonthPaise: number | null;
  haptaDueDay: number | null;
  upads: { number: string; date: string; principalPaise: number; outstandingPaise: number; monthlyRate: string }[];
  dues: { haptaPaise: number; haptaMonths: string[]; interestPaise: number; installmentPaise: number; totalPaise: number };
  recent: { date: string; kind: string; description?: string; amountPaise: number }[];
}

const LANGS: { code: Lang; label: string }[] = [
  { code: "gu", label: "ગુજરાતી" },
  { code: "hi", label: "हिन्दी" },
  { code: "en", label: "English" },
];

/**
 * A member's own hisab behind the private link the admin sent on WhatsApp: no sign-in, read-only.
 * The language comes from the link (?l=gu, set by the admin's language when it was sent) or the
 * member's choice on the page.
 */
export default async function MemberHisabPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const lang: Lang = isLang(sp.l) ? sp.l : await getLang();
  const t = makeT(lang);
  const h = await api<MemberHisab>(`/public/member-hisab/${encodeURIComponent(token)}`);
  const money = moneyFmt(h.mandal.currency);
  const d = h.dues;
  const kind = (k: string) => {
    const key = `savings.kind.${k}` as Key;
    const label = t(key);
    return label === key ? k : label;
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 bg-background px-4 py-6">
      <header className="flex items-center gap-3">
        {h.mandal.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- the Mandal's own small logo
          <img src={h.mandal.logoUrl} alt="" className="size-12 rounded-full object-cover ring-2 ring-white" />
        ) : (
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">{h.mandal.name.slice(0, 1)}</span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-primary">{h.mandal.name}</p>
          <h1 className="truncate text-xl font-bold">{t("pub.title", { name: h.member.name })}</h1>
          <p className="text-xs text-muted-foreground">
            {t("pub.member", { no: h.member.membershipNumber.replace(/^M0*/, "") })} · {t("pub.asOf", { date: formatDate(h.asOf) })}
          </p>
        </div>
      </header>

      <nav aria-label={t("pub.lang")} className="flex gap-1.5 text-xs">
        {LANGS.map((l) => (
          <Link key={l.code} href={`?l=${l.code}`} aria-current={l.code === lang ? "page" : undefined} className={cn("rounded-full px-3 py-1 ring-1", l.code === lang ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-foreground/10")}>
            {l.label}
          </Link>
        ))}
      </nav>

      {/* what to pay now */}
      <section className={cn("rounded-3xl p-5 ring-1", d.totalPaise > 0 ? "bg-rose-500/8 ring-rose-500/20" : "bg-emerald-500/10 ring-emerald-500/25")}>
        {d.totalPaise > 0 ? (
          <>
            <p className="text-sm font-medium text-rose-800 dark:text-rose-200">{t("pub.toPay")}</p>
            <p className="text-3xl font-extrabold tabular-nums">{money.fmt(d.totalPaise)}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {d.haptaPaise > 0 && (
                <li className="flex justify-between gap-3">
                  <span>{t("pub.haptaMonths", { months: d.haptaMonths.map((m) => monthName(lang, m, "short")).join(", ") })}</span>
                  <b className="tabular-nums">{money.fmt(d.haptaPaise)}</b>
                </li>
              )}
              {d.interestPaise > 0 && (
                <li className="flex justify-between gap-3">
                  <span>{t("pub.interest")}</span>
                  <b className="tabular-nums">{money.fmt(d.interestPaise)}</b>
                </li>
              )}
              {d.installmentPaise > 0 && (
                <li className="flex justify-between gap-3">
                  <span>{t("pub.installment")}</span>
                  <b className="tabular-nums">{money.fmt(d.installmentPaise)}</b>
                </li>
              )}
            </ul>
          </>
        ) : (
          <p className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="size-5" /> {t("pub.nothing")}
          </p>
        )}
      </section>

      {/* savings */}
      <section className="rounded-3xl bg-card p-5 shadow-card ring-1 ring-foreground/[0.06]">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <PiggyBank className="size-4 text-emerald-600" /> {t("pub.savings")}
        </p>
        <p className="text-3xl font-extrabold tabular-nums">{money.fmt(h.savingsPaise)}</p>
        {h.haptaPerMonthPaise && h.haptaDueDay && <p className="mt-1 text-sm text-muted-foreground">{t("pub.perMonth", { amount: money.fmt(h.haptaPerMonthPaise), day: h.haptaDueDay })}</p>}
      </section>

      {/* upads */}
      {h.upads.length > 0 && (
        <section className="rounded-3xl bg-card p-5 shadow-card ring-1 ring-foreground/[0.06]">
          <h2 className="mb-2 flex items-center gap-2 font-semibold">
            <HandCoins className="size-4 text-orange-600" /> {t("pub.upads")}
          </h2>
          <ul className="divide-y text-sm">
            {h.upads.map((u) => (
              <li key={u.number} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 text-muted-foreground">{t("pub.upadLine", { number: u.number, date: formatDate(u.date), rate: u.monthlyRate })}</span>
                <span className="shrink-0 text-right">
                  <span className="block text-[11px] text-muted-foreground">{t("pub.stillOwed")}</span>
                  <b className="tabular-nums">{money.fmt(u.outstandingPaise)}</b>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* recent entries */}
      <section className="rounded-3xl bg-card p-5 shadow-card ring-1 ring-foreground/[0.06]">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <ReceiptText className="size-4 text-sky-600" /> {t("pub.recent")}
        </h2>
        {h.recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pub.noEntries")}</p>
        ) : (
          <ul className="divide-y text-sm">
            {h.recent.map((e, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block">{kind(e.kind)}</span>
                  <span className="block text-xs text-muted-foreground">{formatDate(e.date)}</span>
                </span>
                <b className={cn("shrink-0 tabular-nums", e.amountPaise < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-300")}>
                  {e.amountPaise > 0 ? "+" : ""}
                  {money.fmt(e.amountPaise)}
                </b>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-auto flex flex-col items-center gap-1 pt-2 text-center text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <Lock className="size-3.5" /> {t("pub.readOnly")}
        </p>
        {h.mandal.contactPhone && (
          <p>
            {t("pub.ask", { phone: "" })}
            <a href={`tel:${h.mandal.contactPhone}`} className="font-semibold text-primary">
              {h.mandal.contactPhone}
            </a>
          </p>
        )}
        <p className="font-semibold text-primary">MandalHisab</p>
      </footer>
    </main>
  );
}
