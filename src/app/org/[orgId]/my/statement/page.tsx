import { CalendarDays } from "lucide-react";
import { api, qs } from "@/lib/server/api";
import { ActionRow } from "@/components/app/bits";
import { getMyMember, MyFrame, NotLinked } from "@/features/my/frame";
import { StatementView, type Statement } from "@/features/statement/statement-view";
import { getT } from "@/i18n/server";

export const metadata = { title: "My statement" };

/** My statement with a running balance, and the way to the one-page year statement. */
export default async function MyStatementPage({ params }: PageProps<"/org/[orgId]/my/statement">) {
  const { orgId } = await params;
  const [me, { t }] = await Promise.all([getMyMember(orgId), getT()]);
  if (!me.linked) return <NotLinked />;
  const path = `/orgs/${orgId}/me/statement`;
  const s = await api<Statement>(path);
  return (
    <MyFrame orgId={orgId} tab="statement" title={t("mine.tStatement")}>
      <div className="no-print mb-4 rounded-2xl bg-card p-1.5 shadow-card ring-1 ring-foreground/[0.06]">
        <ActionRow href={`/org/${orgId}/my/year`} tone="pink" icon={<CalendarDays />} title={t("mine.tYear")} subtitle={t("mine.yearSub")} />
      </div>
      <StatementView s={s} csvHref={`/api/export${qs({ path })}`} />
    </MyFrame>
  );
}
