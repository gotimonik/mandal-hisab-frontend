import Link from "next/link";
import { ClipboardList, ScanLine } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { api, qs } from "@/lib/server/api";
import { can, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { FormNote } from "@/components/app/form-bits";
import { requestMonth } from "@/lib/server/today";
import { getT } from "@/i18n/server";
import { monthName } from "@/i18n/core";
import { LiveRefresh } from "@/components/app/live-refresh";
import { CollectDay, type DayRow, type DaySummary } from "@/features/collect-day/collect-day";

export const metadata = { title: "Collection day" };

/** Collection day: the meeting-day screen — who still has to pay this month, and what has come in today. */
export default async function CollectDayPage({ params }: PageProps<"/org/[orgId]/collect">) {
  const { orgId } = await params;
  const [org, { t, lang }, month] = await Promise.all([getOrg(orgId), getT(), requestMonth()]);
  if (!can(org, "payments.record") || org.status !== "active") {
    return (
      <div className="max-w-2xl">
        <PageHeader title={t("cday.title")} />
        <FormNote tone="warn">{t("cday.notAllowed")}</FormNote>
      </div>
    );
  }
  const [sheet, summary] = await Promise.all([api<{ rows: DayRow[] }>(`/orgs/${orgId}/collection-sheet${qs({ month })}`), api<DaySummary>(`/orgs/${orgId}/collect-day`)]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={t("cday.title")}
        description={t("cday.desc")}
        actions={
          <>
            <Link href={`/org/${orgId}/collect/screenshot`} className={buttonVariants({ variant: "outline" })}>
              <ScanLine /> {t("byshot.button")}
            </Link>
            <Link href={`/org/${orgId}/meetings/day-sheet`} className={buttonVariants({ variant: "outline" })}>
              <ClipboardList /> {t("dsheet.button")}
            </Link>
          </>
        }
      />
      {/* several people collect at the meeting: show each other's entries */}
      <LiveRefresh everyMs={30_000} />
      <CollectDay orgId={orgId} mandalName={org.name} monthLabel={monthName(lang, month)} rows={sheet.rows} summary={summary} methods={org.settings.paymentMethods?.length ? org.settings.paymentMethods : ["cash"]} />
    </div>
  );
}
