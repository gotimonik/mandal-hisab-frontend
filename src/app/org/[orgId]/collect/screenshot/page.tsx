import { api, qs } from "@/lib/server/api";
import { can, getOrg } from "@/lib/server/data";
import { requestMonth } from "@/lib/server/today";
import { getT } from "@/i18n/server";
import { PageHeader } from "@/components/app/page-header";
import { FormNote } from "@/components/app/form-bits";
import { ByScreenshot, type ShotRow } from "@/features/collect-day/by-screenshot";

export const metadata = { title: "Payment by screenshot" };

/** The admin records what members paid from the payment screenshots they sent (e.g. on WhatsApp). */
export default async function CollectScreenshotPage({ params }: PageProps<"/org/[orgId]/collect/screenshot">) {
  const { orgId } = await params;
  const [org, { t }, month] = await Promise.all([getOrg(orgId), getT(), requestMonth()]);
  const allowed = can(org, "payments.record") && org.status === "active";
  const sheet = allowed ? await api<{ rows: ShotRow[] }>(`/orgs/${orgId}/collection-sheet${qs({ month })}`) : null;
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t("byshot.title")} description={t("byshot.desc")} />
      {sheet ? <ByScreenshot orgId={orgId} rows={sheet.rows.map(({ memberId, name, membershipNumber, totalPaise }) => ({ memberId, name, membershipNumber, totalPaise }))} /> : <FormNote tone="warn">{t("cday.notAllowed")}</FormNote>}
    </div>
  );
}
