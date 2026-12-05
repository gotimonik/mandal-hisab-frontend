import Link from "next/link";
import { Phone, Users } from "lucide-react";
import { api, qs } from "@/lib/server/api";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { SearchBox } from "@/components/app/filter-bar";
import { MemberAvatar } from "@/components/app/bits";
import { getT } from "@/i18n/server";

interface AllMembers {
  mandals: { _id: string; name: string; members: number; missingPhone: number; canManage: boolean }[];
  items: { _id: string; organizationId: string; mandalName: string; name: string; membershipNumber?: string; phone?: string | null; status: string; inMandals: number }[];
  total: number;
  limited: boolean;
}

export const metadata = { title: "All members" };

/** Every member of every Mandal the person helps run, in one searchable list. */
export default async function AllMembersPage({ searchParams }: PageProps<"/all-members">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const mandal = typeof sp.mandal === "string" ? sp.mandal : "";
  const [data, { t }] = await Promise.all([api<AllMembers>(`/me/all-members${qs({ q })}`), getT()]);
  const items = mandal ? data.items.filter((m) => m.organizationId === mandal) : data.items;

  if (!data.mandals.length) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("across.all.title")} />
        <EmptyState icon={<Users />} title={t("across.all.noAccess")} />
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader title={t("across.all.title")} description={t("across.all.desc")} />
      {/* each Mandal: how many members, how many still without a phone */}
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link
          href={`/all-members${qs({ q })}`}
          aria-current={!mandal ? "page" : undefined}
          className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ${!mandal ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-foreground/10"}`}
        >
          {t("common.all")}
        </Link>
        {data.mandals.map((m) => (
          <Link
            key={m._id}
            href={`/all-members${qs({ q, mandal: m._id })}`}
            aria-current={mandal === m._id ? "page" : undefined}
            className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ${mandal === m._id ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-foreground/10"}`}
          >
            {m.name} · {m.members}
          </Link>
        ))}
      </div>
      {data.mandals
        .filter((m) => m.canManage && m.missingPhone > 0 && (!mandal || mandal === m._id))
        .map((m) => (
          <Link key={m._id} href={`/org/${m._id}/members/contacts`} className="flex items-center gap-3 rounded-xl bg-amber-500/8 p-3 text-sm ring-1 ring-amber-500/25 hover:bg-amber-500/12">
            <Phone className="size-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <span className="min-w-0 flex-1 truncate">
              <b>{m.name}</b> · {t("across.all.missingN", { n: m.missingPhone })}
            </span>
            <span className="shrink-0 font-semibold text-primary">{t("across.all.addPhones")}</span>
          </Link>
        ))}
      <SearchBox defaultValue={q} placeholder={t("across.all.searchPh")} label={t("common.search")} buttonLabel={t("common.search")} hidden={{ mandal }} />
      {items.length === 0 ? (
        <EmptyState icon={<Users />} title={t("across.all.none")} />
      ) : (
        <ul className="flex flex-col divide-y divide-foreground/[0.06] overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
          {items.map((m) => (
            <li key={m._id}>
              <Link href={`/org/${m.organizationId}/members/${m._id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50">
                <MemberAvatar name={m.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {m.mandalName}
                    {m.membershipNumber ? ` · ${m.membershipNumber}` : ""} · {m.phone || t("across.all.noPhone")}
                  </span>
                </span>
                {m.inMandals > 1 && <span className="shrink-0 rounded-full bg-violet-500/10 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:text-violet-300">{t("across.all.inN", { n: m.inMandals })}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.limited && <p className="text-center text-xs text-muted-foreground">{t("across.all.limited", { n: data.items.length, total: data.total })}</p>}
    </div>
  );
}
