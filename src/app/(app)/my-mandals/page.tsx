import Link from "next/link";
import { ChevronRight, FileText, Landmark } from "lucide-react";
import { api } from "@/lib/server/api";
import { moneyFmt } from "@/lib/currency";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { MemberAvatar } from "@/components/app/bits";
import { OrgLogo } from "@/components/app/org-logo";
import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/i18n/server";

interface MandalHisab {
  _id: string;
  name: string;
  logoUrl: string | null;
  currency: string;
  linked: boolean;
  member?: { name: string; membershipNumber?: string };
  savingsPaise?: number;
  haptaDuePaise?: number;
  haptaDueMonths?: number;
  upadPaise?: number;
  upadInterestDuePaise?: number;
  upadInstallmentDuePaise?: number;
  payNowPaise?: number;
}

export const metadata = { title: "My hisab in all Mandals" };

/** The signed-in person's own savings and dues in every Mandal, on one page. */
export default async function MyMandalsPage() {
  const [{ items }, { t }] = await Promise.all([api<{ items: MandalHisab[] }>("/me/mandals"), getT()]);
  const linked = items.filter((m) => m.linked);
  // totals only make sense when every Mandal counts in the same currency
  const oneCurrency = new Set(linked.map((m) => m.currency)).size === 1;
  const total = oneCurrency ? moneyFmt(linked[0]?.currency) : null;
  const sum = (k: "savingsPaise" | "payNowPaise") => linked.reduce((s, m) => s + (m[k] ?? 0), 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <PageHeader title={t("across.mine.title")} description={t("across.mine.desc")} />
      {linked.length === 0 && <EmptyState icon={<Landmark />} title={t("across.mine.none")} />}
      {total && linked.length > 1 && (
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-emerald-500/25">
            <p className="text-xs text-muted-foreground">{t("across.mine.totalSavings")}</p>
            <p className="text-xl font-extrabold tabular-nums text-success">{total.fmt(sum("savingsPaise"))}</p>
          </div>
          <div className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-rose-500/25">
            <p className="text-xs text-muted-foreground">{t("across.mine.totalPay")}</p>
            <p className={`text-xl font-extrabold tabular-nums ${sum("payNowPaise") > 0 ? "text-destructive" : ""}`}>{total.fmt(sum("payNowPaise"))}</p>
          </div>
        </section>
      )}
      <ul className="flex flex-col gap-3">
        {items.map((m) => {
          const f = moneyFmt(m.currency);
          const rows: [string, number][] = m.linked
            ? ([
                [t("across.mine.haptaDue", { n: m.haptaDueMonths ?? 0 }), m.haptaDuePaise ?? 0],
                [t("across.mine.upadInterest"), m.upadInterestDuePaise ?? 0],
                [t("across.mine.upadInst"), m.upadInstallmentDuePaise ?? 0],
                [t("across.mine.upad"), m.upadPaise ?? 0],
              ] as [string, number][]).filter(([, v]) => v > 0)
            : [];
          return (
            <li key={m._id} className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">
              <Link href={`/org/${m._id}`} className="flex items-center gap-3">
                <OrgLogo logoUrl={m.logoUrl}>
                  <MemberAvatar name={m.name} />
                </OrgLogo>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.name}</span>
                  {m.member && <span className="block truncate text-xs text-muted-foreground">{[m.member.name, m.member.membershipNumber].filter(Boolean).join(" · ")}</span>}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </Link>
              {!m.linked ? (
                <p className="mt-2 text-sm text-muted-foreground">{t("across.mine.notLinked")}</p>
              ) : (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-emerald-500/8 p-2.5">
                      <p className="text-xs text-muted-foreground">{t("across.mine.savings")}</p>
                      <p className="font-bold tabular-nums text-success">{f.fmt(m.savingsPaise ?? 0)}</p>
                    </div>
                    <div className={`rounded-xl p-2.5 ${(m.payNowPaise ?? 0) > 0 ? "bg-rose-500/8" : "bg-muted/60"}`}>
                      <p className="text-xs text-muted-foreground">{t("across.mine.payNow")}</p>
                      <p className={`font-bold tabular-nums ${(m.payNowPaise ?? 0) > 0 ? "text-destructive" : ""}`}>{(m.payNowPaise ?? 0) > 0 ? f.fmt(m.payNowPaise ?? 0) : t("across.mine.allClear")}</p>
                    </div>
                  </div>
                  {rows.length > 0 && (
                    <dl className="mt-2 flex flex-col gap-1 text-sm">
                      {rows.map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">{k}</dt>
                          <dd className="tabular-nums">{f.fmt(v)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className="mt-3 flex gap-2">
                    <Link href={`/org/${m._id}/my`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      {t("across.mine.open")}
                    </Link>
                    <Link href={`/org/${m._id}/my/year`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      <FileText /> {t("across.mine.statement")}
                    </Link>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
