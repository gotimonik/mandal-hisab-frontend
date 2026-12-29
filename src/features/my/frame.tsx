import { cache, type ReactNode } from "react";
import { api } from "@/lib/server/api";
import { ChipLinks } from "@/components/app/chip-links";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { getT } from "@/i18n/server";

export interface MyMember {
  name: string;
  membershipNumber: string;
  haptaShares?: number;
}
/** The signed-in person's own member record in this Mandal (asked for once per request). */
export const getMyMember = cache((orgId: string) => api<{ linked: boolean; member: MyMember | null }>(`/orgs/${orgId}/me`));

export type MyTab = "savings" | "hapta" | "upad" | "payments" | "statement";

/** Every "My hisab" page: its title, and one tap to each of the others. */
export async function MyFrame({ orgId, tab, title, actions, children }: { orgId: string; tab: MyTab; title: string; actions?: ReactNode; children: ReactNode }) {
  const { t } = await getT();
  const base = `/org/${orgId}/my`;
  const tabs: { key: MyTab; label: string; href: string }[] = [
    { key: "savings", label: t("mine.tSavings"), href: base },
    { key: "hapta", label: t("mine.tHapta"), href: `${base}/hapta` },
    { key: "upad", label: t("mine.tUpad"), href: `${base}/upad` },
    { key: "payments", label: t("mine.tPayments"), href: `${base}/payments` },
    { key: "statement", label: t("mine.tStatement"), href: `${base}/statement` },
  ];
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={title} actions={actions} />
      <ChipLinks items={tabs} current={tab} label={t("mine.myHisab")} />
      {children}
    </div>
  );
}

/** Shown instead when the login isn't tied to a member record. */
export async function NotLinked() {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t("mine.myHisab")} />
      <EmptyState title={t("my.notLinked")} description={t("my.notLinkedDesc")} />
    </>
  );
}

/** A heading with rows under it, in one card. */
export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="divide-y overflow-hidden rounded-2xl bg-card text-sm shadow-card ring-1 ring-foreground/[0.06]">
      {children}
    </ul>
  );
}
