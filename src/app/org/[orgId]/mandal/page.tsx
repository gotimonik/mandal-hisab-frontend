import type { ReactNode } from "react";
import { CalendarCheck, History, MapPin, Phone, Vote } from "lucide-react";
import { api } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import type { MyUpadRequests } from "@/lib/types";
import { ActionRow, SectionTitle } from "@/components/app/bits";
import { OrgLogo } from "@/components/app/org-logo";
import { PageHeader } from "@/components/app/page-header";
import { getMyMember } from "@/features/my/frame";
import type { MyShare } from "@/features/my/share-today";
import { getT } from "@/i18n/server";
import { monthName } from "@/i18n/core";

export const metadata = { title: "Mandal details" };

/** What every member may know about the Mandal: its money (totals only), its rules, and who to call. */
export default async function MandalPage({ params }: PageProps<"/org/[orgId]/mandal">) {
  const { orgId } = await params;
  const [org, me, money, { t, lang }] = await Promise.all([getOrg(orgId), getMyMember(orgId), getMoney(orgId), getT()]);
  const [share, upad] = me.linked ? await Promise.all([api<MyShare | null>(`/orgs/${orgId}/me/share`).catch(() => null), api<MyUpadRequests>(`/orgs/${orgId}/me/upad-requests`).catch(() => null)]) : [null, null];
  const { monthlyHapta: hapta, fundLoans, endMonth } = org.settings;
  const place = [org.address, org.city].filter(Boolean).join(", ");
  const card = "rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]";
  const lines = (rows: [string, ReactNode][]) => (
    <dl className={`${card} divide-y px-4 text-sm`}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex min-h-12 items-center justify-between gap-4 py-2.5">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
  const shares = me.member?.haptaShares ?? 1;
  const rules: [string, ReactNode][] = [];
  if (hapta) {
    rules.push([t("mine.ruleHapta"), money.short(hapta.amountPaise)]);
    if (shares > 1) rules.push([t("mine.ruleShares"), `${shares} × ${money.short(hapta.amountPaise)} = ${money.short(hapta.amountPaise * shares)}`]);
    rules.push([t("mine.ruleDue"), t("mine.dayX", { n: hapta.dueDay })]);
  }
  rules.push([t("mine.ruleRate"), t("mine.rateX", { rate: fundLoans.defaultMonthlyRate })]);
  rules.push([t("mine.runs"), endMonth ? monthName(lang, endMonth) : t("mine.noEnd")]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("mine.tMandal")} />
      <div className="mb-5 flex items-center gap-3">
        <OrgLogo logoUrl={org.logoUrl} className="size-12 rounded-2xl">
          {null}
        </OrgLogo>
        <div className="min-w-0">
          <p className="text-xl leading-tight font-bold">{org.name}</p>
          {org.description && <p className="text-sm text-muted-foreground">{org.description}</p>}
        </div>
      </div>
      {share && share.totalPaise > 0 && (
        <section className="mb-5">
          <div className="bg-hero mb-3 rounded-3xl p-5">
            <p className="text-sm font-medium text-white/85">{t("mine.money")}</p>
            <p className="text-4xl font-extrabold tracking-tight tabular-nums">{money.short(share.totalPaise)}</p>
            <p className="mt-1 text-xs text-white/85">{t("mine.moneyNote")}</p>
          </div>
          {lines([[t("mine.members"), share.members], ...(upad ? ([[t("mine.available"), money.short(upad.availablePaise)], [t("mine.upadOut"), money.short(upad.upadOutPaise ?? 0)]] as [string, ReactNode][]) : [])])}
        </section>
      )}
      <section className="mb-5">
        <SectionTitle>{t("mine.rules")}</SectionTitle>
        {lines(rules)}
      </section>
      <section className="mb-5">
        <SectionTitle>{t("mine.contact")}</SectionTitle>
        <div className={`${card} divide-y text-sm`}>
          {org.contactPhone ? (
            <a href={`tel:${org.contactPhone.replace(/[^\d+]/g, "")}`} className="flex min-h-14 items-center gap-3 px-4 text-[0.9375rem] font-semibold text-primary active:bg-muted">
              <Phone className="size-5" /> <span className="flex-1">{t("mine.call")}</span> <span className="tabular-nums">{org.contactPhone}</span>
            </a>
          ) : (
            <p className="px-4 py-3.5 text-muted-foreground">{t("mine.noContact")}</p>
          )}
          {place && (
            <p className="flex items-center gap-3 px-4 py-3.5">
              <MapPin className="size-5 shrink-0 text-muted-foreground" /> {place}
            </p>
          )}
        </div>
      </section>
      <div className={`${card} p-1.5`}>
        <ActionRow href={`/org/${orgId}/meetings`} tone="sky" icon={<CalendarCheck />} title={t("nav.meetings")} />
        <ActionRow href={`/org/${orgId}/votes`} tone="violet" icon={<Vote />} title={t("nav.votes")} />
        <ActionRow href={`/org/${orgId}/changes`} tone="violet" icon={<History />} title={t("chg.title")} />
      </div>
    </div>
  );
}
