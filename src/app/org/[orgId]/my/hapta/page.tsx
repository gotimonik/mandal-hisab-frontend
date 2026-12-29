import { api } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import { SectionTitle } from "@/components/app/bits";
import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { HaptaMonths } from "@/features/my/hapta-months";
import { getMyMember, MyFrame, NotLinked } from "@/features/my/frame";
import type { MySchemeRow } from "@/features/my/my-schemes";
import { PaymentRequestDialog } from "@/features/my/payment-request";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "My hapta" };

/** Every month of my hapta: paid, due and coming, for each scheme I'm in. */
export default async function MyHaptaPage({ params }: PageProps<"/org/[orgId]/my/hapta">) {
  const { orgId } = await params;
  const [me, org, rows, { t }] = await Promise.all([getMyMember(orgId), getOrg(orgId), api<MySchemeRow[]>(`/orgs/${orgId}/me/schemes`), getT()]);
  if (!me.linked) return <NotLinked />;
  const money = await getMoney(orgId);
  return (
    <MyFrame orgId={orgId} tab="hapta" title={t("mine.tHapta")} actions={org.status === "active" ? <PaymentRequestDialog methods={org.settings.paymentMethods} /> : undefined}>
      {rows.length === 0 && <EmptyState title={t("my.noSchemes")} />}
      {rows.map((r) => {
        const owed = Math.max(0, r.duePaise - r.paidPaise);
        const figures: [string, number, string][] = [
          [t("my.paidSoFar"), r.totalPaidPaise, "text-success"],
          [t("my.stillDue"), owed, owed > 0 ? "text-destructive" : ""],
          [t("my.paidAhead"), r.paidAheadPaise, "text-sky-700"],
        ];
        return (
          <section key={r.scheme._id} className="mb-6" aria-label={r.scheme.name}>
            {(rows.length > 1 || r.scheme.status !== "active") && <SectionTitle action={r.scheme.status !== "active" ? <StatusBadge status={r.scheme.status} /> : undefined}>{r.scheme.name}</SectionTitle>}
            <dl className="mb-3 grid grid-cols-3 divide-x rounded-2xl bg-card py-3 text-center shadow-card ring-1 ring-foreground/[0.06]">
              {figures.map(([k, v, look]) => (
                <div key={k} className="px-1.5">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className={cn("text-lg font-bold tabular-nums", look)}>{money.short(v)}</dd>
                </div>
              ))}
            </dl>
            <HaptaMonths schedule={r.schedule} t={t} money={money} />
          </section>
        );
      })}
    </MyFrame>
  );
}
