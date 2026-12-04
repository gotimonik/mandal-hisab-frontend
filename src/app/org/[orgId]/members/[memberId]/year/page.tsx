import { api, qs } from "@/lib/server/api";
import { getMoney } from "@/lib/server/data";
import { getT } from "@/i18n/server";
import { YearStatementView, type YearStatement } from "@/features/statement/year-statement-view";

export const metadata = { title: "Yearly statement" };

export default async function MemberYearPage({ params, searchParams }: PageProps<"/org/[orgId]/members/[memberId]/year">) {
  const { orgId, memberId } = await params;
  const sp = await searchParams;
  const fy = typeof sp.fy === "string" && /^\d{4}$/.test(sp.fy) ? sp.fy : undefined;
  const [y, money, { t, lang }] = await Promise.all([api<YearStatement>(`/orgs/${orgId}/members/${memberId}/year-statement${qs({ fy })}`), getMoney(orgId), getT()]);
  const base = `/org/${orgId}/members/${memberId}/year`;
  return <YearStatementView y={y} money={money} t={t} lang={lang} base={base} sharePath={`${base}?fy=${y.fy.start}`} />;
}
