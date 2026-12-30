import { can, getAccounts, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { FormNote } from "@/components/app/form-bits";
import { getT } from "@/i18n/server";
import { CashCount } from "@/features/tools/cash-count";

export const metadata = { title: "Count the cash" };

/** Count the notes in hand and compare with the cash the app shows. */
export default async function CashCountPage({ params, searchParams }: PageProps<"/org/[orgId]/tools/cash-count">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : undefined;
  const [org, { t }] = await Promise.all([getOrg(orgId), getT()]);
  if (!can(org, "accounts.view")) {
    return (
      <div className="max-w-2xl">
        <PageHeader title={t("ccount.title")} />
        <FormNote tone="warn">{t("ccount.notAllowed")}</FormNote>
      </div>
    );
  }
  const accounts = (await getAccounts(orgId)).filter((a) => a.type === "cash" && (a.isActive || a.balancePaise !== 0));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("ccount.title")} description={t("ccount.desc")} />
      <CashCount accounts={accounts.map((a) => ({ _id: a._id, name: a.name, balancePaise: a.balancePaise }))} save={can(org, "payments.record") && org.status === "active" ? { orgId, month } : undefined} />
    </div>
  );
}
