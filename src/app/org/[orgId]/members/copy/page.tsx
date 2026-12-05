import { api } from "@/lib/server/api";
import { can, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { FormNote } from "@/components/app/form-bits";
import { CopyMembersForm, type Candidate, type CopySource } from "@/features/members/copy-members-form";
import { getT } from "@/i18n/server";

export const metadata = { title: "Copy members" };

/** Copy members (name, phone, email) from another Mandal the admin belongs to. */
export default async function CopyMembersPage({ params }: PageProps<"/org/[orgId]/members/copy">) {
  const { orgId } = await params;
  const [org, { t }] = await Promise.all([getOrg(orgId), getT()]);
  if (!can(org, "members.manage")) {
    return (
      <div className="max-w-3xl">
        <PageHeader title={t("across.copy.title")} />
        <FormNote tone="warn">{t("contacts.onlyAdmin")}</FormNote>
      </div>
    );
  }
  const sources = await api<CopySource[]>(`/orgs/${orgId}/members-copy/sources`);
  // just one other Mandal: show its members straight away
  const initial = sources.length === 1 ? { from: sources[0]._id, items: (await api<{ items: Candidate[] }>(`/orgs/${orgId}/members-copy/from/${sources[0]._id}`)).items } : undefined;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("across.copy.title")} description={t("across.copy.desc")} />
      <CopyMembersForm orgId={orgId} sources={sources} initial={initial} />
    </div>
  );
}
