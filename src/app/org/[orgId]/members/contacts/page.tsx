import { api, qs } from "@/lib/server/api";
import { can, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { FormNote } from "@/components/app/form-bits";
import { ContactsForm, type ContactRow } from "@/features/members/contacts-form";
import { getT } from "@/i18n/server";

export const metadata = { title: "Members' phone numbers" };

/** Every member's phone number (and email) on one page. */
export default async function MemberContactsPage({ params }: PageProps<"/org/[orgId]/members/contacts">) {
  const { orgId } = await params;
  const [org, { t }] = await Promise.all([getOrg(orgId), getT()]);
  if (!can(org, "members.manage")) {
    return (
      <div className="max-w-3xl">
        <PageHeader title={t("contacts.title")} />
        <FormNote tone="warn">{t("contacts.onlyAdmin")}</FormNote>
      </div>
    );
  }
  // every member who hasn't left, in pages of 200
  const rows: ContactRow[] = [];
  for (let page = 1; page <= 25; page++) {
    const r = await api<{ items: (ContactRow & { status: string })[]; total: number }>(`/orgs/${orgId}/members${qs({ page, pageSize: 200 })}`);
    rows.push(...r.items.filter((m) => m.status !== "left").map((m) => ({ _id: m._id, membershipNumber: m.membershipNumber, name: m.name, nameEnglish: m.nameEnglish ?? null, phone: m.phone ?? null, email: m.email ?? null })));
    if (page * 200 >= r.total || r.items.length === 0) break;
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("contacts.title")} description={t("contacts.desc")} />
      <ContactsForm orgId={orgId} rows={rows} />
    </div>
  );
}
