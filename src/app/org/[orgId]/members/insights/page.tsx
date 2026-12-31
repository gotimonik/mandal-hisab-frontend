import type { ReactNode } from "react";
import Link from "next/link";
import { AlarmClock, BellRing, HandCoins, PiggyBank, Sprout, TrendingUp, Users } from "lucide-react";
import { api } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { formatDate } from "@/lib/format";
import { monthName } from "@/i18n/core";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Member insights" };

interface Person {
  memberId: string;
  name: string;
  phone: string | null;
}
interface Insights {
  mandal: string;
  asOf: string;
  month: string;
  upadDueDay: number;
  members: number;
  summary: { onTime: number; behind: number; behindPaise: number; upadDuePaise: number; savingsPaise: number; tookUpad: number };
  behind: (Person & { haptaPaise: number; upadPaise: number; months: number; totalPaise: number })[];
  upadDue: (Person & { interestPaise: number; installmentPaise: number; totalPaise: number })[];
  quiet: (Person & { lastPaidOn: string | null; days: number | null })[];
  quietDays: number;
  savers: (Person & { savingsPaise: number })[];
  neverUpad: (Person & { savingsPaise: number })[];
}

const AVATAR = ["bg-indigo-100 text-indigo-800", "bg-sky-100 text-sky-800", "bg-amber-100 text-amber-900", "bg-violet-100 text-violet-800", "bg-rose-100 text-rose-800", "bg-teal-100 text-teal-800"];

function Card({ icon, title, hint, tone, count, none, children }: { icon: ReactNode; title: string; hint: string; tone: string; count: number; none: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-border">
      <header className="mb-3 flex items-start gap-2.5">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[1.125rem]", tone)}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <h2 className="font-bold">{title}</h2>
            <span className="rounded-full bg-muted px-2 text-xs font-semibold tabular-nums">{count}</span>
          </span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
      </header>
      {count === 0 ? <p className="rounded-xl bg-muted/60 px-3 py-3 text-sm text-muted-foreground">{none}</p> : <ul className="flex flex-col divide-y divide-border/70">{children}</ul>}
    </section>
  );
}
function PersonRow({ p, i, href, sub, right, wa, waLabel }: { p: Person; i: number; href: string; sub: ReactNode; right: ReactNode; wa?: string; waLabel: string }) {
  return (
    <li className="flex items-center gap-2.5 py-2">
      <span aria-hidden className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold", AVATAR[i % AVATAR.length])}>{p.name.slice(0, 1)}</span>
      <Link href={href} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{p.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </Link>
      <span className="shrink-0 text-right text-sm font-bold tabular-nums">{right}</span>
      {wa && p.phone && <WhatsAppButton phone={p.phone} text={wa} label={waLabel} iconOnly size="icon-sm" variant="ghost" />}
    </li>
  );
}

/**
 * Member insights: the lists an admin acts on — who is behind (and for how many months), whose
 * upad falls due this month, who hasn't paid for a long time, the top savers and who has never
 * taken an upad — with a WhatsApp nudge next to each name.
 */
export default async function MemberInsightsPage({ params }: PageProps<"/org/[orgId]/members/insights">) {
  const { orgId } = await params;
  const [org, d, money, { t, lang }] = await Promise.all([getOrg(orgId), api<Insights>(`/orgs/${orgId}/member-insights`), getMoney(orgId), getT()]);
  const month = monthName(lang, d.month);
  const s = d.summary;

  const LIMIT = 15;
  const more = (n: number) => (n > LIMIT ? <li className="py-2 text-center text-xs text-muted-foreground">{t("insights.more", { n: n - LIMIT })}</li> : null);

  const tiles = [
    { label: t("insights.tOnTime"), value: `${s.onTime}/${d.members}`, cls: "text-emerald-700" },
    { label: t("insights.tBehind"), value: money.short(s.behindPaise), sub: t("insights.nMembers", { n: s.behind }), cls: "text-rose-700" },
    { label: t("insights.tUpadDue", { month }), value: money.short(s.upadDuePaise), cls: "text-amber-700" },
    { label: t("insights.tSavings"), value: money.short(s.savingsPaise), sub: t("insights.tookUpad", { n: s.tookUpad }), cls: "text-indigo-700" },
  ];

  return (
    <div className="max-w-5xl">
      <PageHeader title={t("insights.title")} description={t("insights.desc", { date: formatDate(d.asOf) })} />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-border">
            <p className="text-xs text-muted-foreground">{x.label}</p>
            <p className={cn("text-xl font-extrabold tabular-nums", x.cls)}>{x.value}</p>
            {x.sub && <p className="text-xs text-muted-foreground">{x.sub}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card none={t("insights.none")} icon={<AlarmClock />} title={t("insights.behind")} hint={t("insights.behindHint")} tone="bg-rose-500/12 text-rose-700" count={d.behind.length}>
          {d.behind.slice(0, LIMIT).map((p, i) => (
            <PersonRow
              key={p.memberId}
              p={p}
              i={i} href={`/org/${orgId}/members/${p.memberId}`} waLabel={t("wa.remind")}
              sub={[t("insights.months", { n: p.months }), p.haptaPaise > 0 && `${t("insights.hapta")} ${money.short(p.haptaPaise)}`, p.upadPaise > 0 && `${t("insights.upad")} ${money.short(p.upadPaise)}`].filter(Boolean).join(" · ")}
              right={<span className="text-rose-700">{money.short(p.totalPaise)}</span>}
              wa={t("insights.waBehind", { name: p.name, mandal: d.mandal, amount: money.fmt(p.totalPaise) })}
            />
          ))}
          {more(d.behind.length)}
        </Card>

        <Card none={t("insights.none")} icon={<HandCoins />} title={t("insights.upadDue", { month })} hint={t("insights.upadDueHint", { day: d.upadDueDay })} tone="bg-amber-500/15 text-amber-800" count={d.upadDue.length}>
          {d.upadDue.slice(0, LIMIT).map((p, i) => (
            <PersonRow
              key={p.memberId}
              p={p}
              i={i} href={`/org/${orgId}/members/${p.memberId}`} waLabel={t("wa.remind")}
              sub={[p.interestPaise > 0 && `${t("insights.interest")} ${money.short(p.interestPaise)}`, p.installmentPaise > 0 && `${t("insights.installment")} ${money.short(p.installmentPaise)}`].filter(Boolean).join(" · ")}
              right={<span className="text-amber-800">{money.short(p.totalPaise)}</span>}
              wa={t("insights.waUpad", { name: p.name, mandal: d.mandal, amount: money.fmt(p.totalPaise), month })}
            />
          ))}
          {more(d.upadDue.length)}
        </Card>

        <Card none={t("insights.none")} icon={<BellRing />} title={t("insights.quiet")} hint={t("insights.quietHint", { n: d.quietDays })} tone="bg-violet-500/12 text-violet-700" count={d.quiet.length}>
          {d.quiet.slice(0, LIMIT).map((p, i) => (
            <PersonRow
              key={p.memberId}
              p={p}
              i={i} href={`/org/${orgId}/members/${p.memberId}`} waLabel={t("wa.remind")}
              sub={p.lastPaidOn ? t("insights.lastPaid", { date: formatDate(p.lastPaidOn) }) : t("insights.neverPaid")}
              right={p.days !== null ? <span className="text-violet-700">{t("insights.days", { n: p.days })}</span> : "—"}
              wa={t("insights.waQuiet", { name: p.name, mandal: d.mandal })}
            />
          ))}
          {more(d.quiet.length)}
        </Card>

        <Card none={t("insights.none")} icon={<TrendingUp />} title={t("insights.savers")} hint={t("insights.saversHint")} tone="bg-emerald-500/12 text-emerald-700" count={d.savers.length}>
          {d.savers.map((p, i) => (
            <PersonRow key={p.memberId} p={p} i={i} href={`/org/${orgId}/members/${p.memberId}`} waLabel={t("wa.remind")} sub={i < 3 ? ["🥇", "🥈", "🥉"][i] : t("insights.rank", { n: i + 1 })} right={<span className="text-emerald-700">{money.short(p.savingsPaise)}</span>} />
          ))}
        </Card>

        <Card none={t("insights.none")} icon={<Sprout />} title={t("insights.neverUpad")} hint={t("insights.neverUpadHint")} tone="bg-sky-500/12 text-sky-700" count={d.neverUpad.length}>
          {d.neverUpad.slice(0, LIMIT).map((p, i) => (
            <PersonRow key={p.memberId} p={p} i={i} href={`/org/${orgId}/members/${p.memberId}`} waLabel={t("wa.remind")} sub={t("insights.savings", { amount: money.short(p.savingsPaise) })} right={<PiggyBank className="size-4 text-sky-600" />} />
          ))}
          {more(d.neverUpad.length)}
        </Card>

        <section className="flex flex-col justify-center gap-2 rounded-2xl bg-muted/60 p-4 text-sm ring-1 ring-border">
          <p className="flex items-center gap-2 font-semibold">
            <Users className="size-4 text-primary" /> {t("insights.nextTitle")}
          </p>
          <p className="text-muted-foreground">{t("insights.nextText")}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/org/${orgId}/members/collect?month=${d.month}&wa1=1`} className="-my-2 inline-block py-2 text-sm font-semibold text-primary underline underline-offset-4">
              {t("insights.nextRemind")}
            </Link>
            <Link href={`/org/${orgId}/meetings/day-sheet`} className="-my-2 inline-block py-2 text-sm font-semibold text-primary underline underline-offset-4">
              {t("dsheet.title")}
            </Link>
          </div>
        </section>
      </div>
      {org.status !== "active" && <p className="mt-3 text-xs text-muted-foreground">{org.status}</p>}
    </div>
  );
}
