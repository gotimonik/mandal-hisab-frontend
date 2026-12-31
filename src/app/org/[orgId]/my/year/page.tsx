import { api, qs } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import { NotLinked } from "@/features/my/frame";
import { getT } from "@/i18n/server";
import { YearStatementView, type YearStatement } from "@/features/statement/year-statement-view";

export const metadata = { title: "My yearly statement" };

export default async function MyYearPage({ params, searchParams }: PageProps<"/org/[orgId]/my/year">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const fy = typeof sp.fy === "string" && /^\d{4}$/.test(sp.fy) ? sp.fy : undefined;
  if (!(await getOrg(orgId)).myMemberId) return <NotLinked />;
  const [y, money, { t, lang }] = await Promise.all([api<YearStatement>(`/orgs/${orgId}/me/year-statement${qs({ fy })}`), getMoney(orgId), getT()]);
  const base = `/org/${orgId}/my/year`;
  return <YearStatementView y={y} money={money} t={t} lang={lang} base={base} sharePath={`${base}?fy=${y.fy.start}`} />;
}
