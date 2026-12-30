import { Vote } from "lucide-react";
import { api } from "@/lib/server/api";
import { getOrg } from "@/lib/server/data";
import { getT } from "@/i18n/server";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { SectionTitle } from "@/components/app/bits";
import { site } from "@/config/site";
import { NewVoteDialog } from "@/features/votes/new-vote";
import { PollCard } from "@/features/votes/poll-card";
import type { Poll } from "@/features/votes/types";

export const metadata = { title: "Voting" };

/** Questions for the members: vote on the open ones, see the results of the rest. */
export default async function VotesPage({ params, searchParams }: PageProps<"/org/[orgId]/votes">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const [org, data, { t }] = await Promise.all([getOrg(orgId), api<{ open: Poll[]; past: Poll[]; canManage: boolean }>(`/orgs/${orgId}/polls`), getT()]);
  const manage = data.canManage && org.status === "active";
  const card = (p: Poll) => <PollCard key={p._id} p={p} orgId={orgId} mandal={org.name} manage={manage} link={`${site.url}/org/${orgId}/votes`} />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("vote.title")} description={t("vote.desc")} actions={manage ? <NewVoteDialog timezone={org.settings.timezone} defaultOpen={sp.new === "1"} /> : undefined} />
      {data.open.length + data.past.length === 0 && <EmptyState icon={<Vote />} title={t("vote.none")} description={t(manage ? "vote.noneAdmin" : "vote.noneMember")} />}
      {data.open.length > 0 && (
        <section aria-label={t("vote.openNow")} className="flex flex-col gap-3">
          {data.open.map(card)}
        </section>
      )}
      {data.past.length > 0 && (
        <section aria-label={t("vote.past")} className="mt-6">
          <SectionTitle>{t("vote.past")}</SectionTitle>
          <div className="flex flex-col gap-3">{data.past.map(card)}</div>
        </section>
      )}
    </div>
  );
}
