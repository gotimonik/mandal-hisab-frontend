import { getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { getT } from "@/i18n/server";
import { UpadCalculator } from "@/features/tools/upad-calculator";

export const metadata = { title: "Upad calculator" };

/** Upad calculator: what an upad costs each month, before taking it. Open to everyone in the Mandal. */
export default async function UpadCalculatorPage({ params }: PageProps<"/org/[orgId]/tools/upad-calculator">) {
  const { orgId } = await params;
  const [org, { t }] = await Promise.all([getOrg(orgId), getT()]);
  const fl = org.settings.fundLoans;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("ucalc.title")} description={t("ucalc.desc")} />
      <UpadCalculator defaultRate={fl?.defaultMonthlyRate ?? "2"} defaultMonths={fl?.installments?.enabled ? fl.installments.count : 0} />
    </div>
  );
}
