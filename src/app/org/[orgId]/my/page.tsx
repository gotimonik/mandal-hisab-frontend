import { redirect } from "next/navigation";
import { api, qs } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import type { MemberLedger } from "@/lib/types";
import { SectionTitle } from "@/components/app/bits";
import { getMyMember, MyFrame, NotLinked } from "@/features/my/frame";
import { PaymentRequestDialog } from "@/features/my/payment-request";
import { ShareToday, type MyShare } from "@/features/my/share-today";
import { SavingsLedgerTable } from "@/features/savings/savings-ledger";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "My savings" };

/** Where the tabs of the old one-page "My account" live now (older notifications and saved links). */
const MOVED: Record<string, string> = { schemes: "/hapta", upad: "/upad", fundloans: "/upad", loans: "/upad", payments: "/payments?show=reported", receipts: "/payments", withdrawals: "/payments?show=withdrawals", statement: "/statement" };

/** My savings: the balance and how it adds up, my share of the Mandal today, and every entry. */
export default async function MyPage({ params, searchParams }: PageProps<"/org/[orgId]/my">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const moved = typeof sp.tab === "string" ? MOVED[sp.tab] : undefined;
  if (moved) redirect(`/org/${orgId}/my${moved}${sp.new === "1" ? "?new=1" : ""}`);
  const [me, org, { t }] = await Promise.all([getMyMember(orgId), getOrg(orgId), getT()]);
  if (!me.linked) return <NotLinked />;
  const money = await getMoney(orgId);
  const [l, share] = await Promise.all([api<MemberLedger>(`/orgs/${orgId}/me/ledger`), api<MyShare | null>(`/orgs/${orgId}/me/share`).catch(() => null)]);
  const x = l.totals;
  const lines: [string, number][] = [
    [t("mine.opening"), x.openingCreditsPaise],
    [t("mine.hapta"), x.haptaPaise],
    [t("mine.earned"), x.interestPaise],
    [t("mine.adjust"), x.adjustmentsPaise],
    [t("mine.withdrawn"), -x.withdrawalsPaise],
  ];
  return (
    <MyFrame orgId={orgId} tab="savings" title={t("mine.tSavings")} actions={org.status === "active" ? <PaymentRequestDialog methods={org.settings.paymentMethods} defaultOpen={sp.pay === "1"} /> : undefined}>
      <section aria-label={t("mine.savings")} className="mb-4 overflow-hidden rounded-3xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
        <div className="bg-hero p-5">
          <p className="text-sm font-medium text-white/85">{t("mine.savings")}</p>
          <p className="text-4xl font-extrabold tracking-tight tabular-nums">{money.short(l.currentBalancePaise)}</p>
          <p className="mt-1 text-xs text-white/80">
            {me.member!.name} · {t("my.memberNo", { no: me.member!.membershipNumber })}
          </p>
        </div>
        <dl className="divide-y px-5 py-1 text-sm">
          {lines
            .filter(([, v], i) => v !== 0 || i === 1)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2.5">
                <dt>{k}</dt>
                <dd className={cn("font-semibold tabular-nums", v < 0 && "text-destructive")}>
                  {v < 0 ? "− " : ""}
                  {money.short(Math.abs(v))}
                </dd>
              </div>
            ))}
        </dl>
      </section>
      {share && share.totalPaise > 0 && <ShareToday share={share} t={t} money={money} />}
      <SectionTitle>{t("mine.ledgerTitle")}</SectionTitle>
      <SavingsLedgerTable l={l} csvHref={`/api/export${qs({ path: `/orgs/${orgId}/me/ledger` })}`} />
    </MyFrame>
  );
}
