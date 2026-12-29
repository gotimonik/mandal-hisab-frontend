import Link from "next/link";
import { redirect } from "next/navigation";
import { cache, Suspense, type ReactNode } from "react";
import { Archive, ArrowRight, Bell, ClipboardCheck, Landmark, Receipt, UserPlus, ChevronDown, ChevronRight, Clock, HandCoins, Layers, Mail, PiggyBank, Pin, ShieldCheck, Sparkles, UserRound, Users } from "lucide-react";
import { JoinOrCreate } from "@/features/onboarding/join-or-create";
import { CopyMandalButton } from "@/features/onboarding/copy-mandal";
import { PinButton } from "@/features/onboarding/pin-button";
import { MandalList } from "@/features/onboarding/mandal-list";
import { moneyFmt } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { api } from "@/lib/server/api";
import { lastOrg } from "@/lib/server/session";
import type { Me } from "@/lib/types";
import { StatusBadge } from "@/components/app/status-badge";
import { IconChip, MemberAvatar, SectionTitle } from "@/components/app/bits";
import { ActionButton } from "@/components/app/action-button";
import { OnboardingActions } from "@/features/onboarding/onboarding-actions";
import { OrgLogo } from "@/components/app/org-logo";
import { getT } from "@/i18n/server";
import { site } from "@/config/site";
import { DemoVideo } from "@/components/app/demo-video";
import type { Key, T } from "@/i18n/core";

interface MyInvitation {
  id: string;
  role: string;
  expiresAt: string;
  organization: { _id: string; name: string; city?: string | null; logoUrl?: string | null } | null;
  invitedByName: string | null;
}

interface MyHisab {
  _id: string;
  currency: string;
  linked: boolean;
  savingsPaise?: number;
  payNowPaise?: number;
}
/** My own savings and dues in each Mandal — asked for once, after the list is already on screen. */
const myHisab = cache(() => api<{ items: MyHisab[] }>("/me/mandals").then((x) => x.items, () => [] as MyHisab[]));

interface Waiting {
  _id: string;
  joins: number;
  payments: number;
  upadPayments: number;
  upadRequests: number;
  expenses: number;
  loans: number;
  unread: number;
}
/** What waits for me in each Mandal; a backend that can't say yet just means no counts. */
const waiting = cache(() => api<{ items: Waiting[] }>("/me/waiting").then((x) => x.items, () => [] as Waiting[]));

export const metadata = { title: "Your Mandals" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const sp = await searchParams;
  const [me, invitations, { t }, last] = await Promise.all([api<Me>("/auth/me"), api<MyInvitation[]>("/invitations/mine"), getT(), lastOrg()]);
  const active = me.organizations.filter((o) => o.membershipStatus === "active" && o.status !== "suspended");
  const pending = me.organizations.filter((o) => o.membershipStatus === "pending");
  // Only jump straight into a Mandal right after signing in (?auto=1). Any other visit —
  // "Create or join a Mandal", the logo, a typed URL — shows this page.
  if (sp.auto === "1" && active.length >= 1 && pending.length === 0 && invitations.length === 0) {
    const target = active.find((o) => o.id === last) ?? (active.length === 1 ? active[0] : null);
    if (target) redirect(`/org/${target.id}`);
  }
  const role = (r: string) => t(`shell.roles.${r}` as Key);
  // the ones in use; archived ones are put away, and those that can't be opened yet are listed apart
  // pinned ones first, the newest pin on top; the rest keep their order (by name)
  const live = active.filter((o) => o.status !== "archived").sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""));
  const archived = active.filter((o) => o.status === "archived");
  const closed = me.organizations.filter((o) => !active.includes(o));
  // the big card: what they pinned, else the Mandal opened last
  const first = (live[0]?.pinnedAt ? live[0] : live.find((o) => o.id === last)) ?? live[0] ?? null;
  const canPin = live.length > 1;
  const others = live.filter((o) => o !== first);
  // across Mandals: only worth a tile once there are two or more
  const running = active.filter((o) => o.role === "admin" || o.role === "manager");
  const tiles = [
    { href: "/personal", icon: <PiggyBank />, tone: "emerald" as const, title: t("ph.open") },
    ...(active.length >= 2 ? [{ href: "/my-mandals", icon: <Layers />, tone: "sky" as const, title: t("across.mine.card") }] : []),
    ...(running.length >= 2 ? [{ href: "/all-members", icon: <Users />, tone: "violet" as const, title: t("across.all.card") }] : []),
  ];
  const joining = sp.new === "1" || sp.join === "1" || typeof sp.code === "string";
  const actions = <OnboardingActions defaultTab={sp.new === "1" ? "create" : "join"} defaultCode={typeof sp.code === "string" ? sp.code.slice(0, 12) : undefined} focusJoin={sp.join === "1" || typeof sp.code === "string"} />;
  const row = (o: Me["organizations"][number], extra?: ReactNode) => (
    <>
    <div className="flex items-center pr-1.5">
    <Link href={`/org/${o.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pr-1 pl-3.5 transition-colors hover:bg-muted/50 active:bg-muted">
      <OrgLogo logoUrl={o.logoUrl}>
        <MemberAvatar name={o.name} />
      </OrgLogo>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{o.name}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {role(o.role)}
          {o.status === "pending" && <StatusBadge status="pending" />}
          {extra}
        </span>
      </span>
      {o.role !== "admin" && !(canPin && o.status !== "archived") && <ChevronRight className="mr-2 size-5 shrink-0 text-muted-foreground" />}
    </Link>
    {o.role === "admin" && <CopyMandalButton orgId={o.id} name={o.name} className="text-muted-foreground/70 hover:text-foreground active:bg-muted" />}
    {o.status !== "archived" && canPin && <PinButton orgId={o.id} name={o.name} pinned={!!o.pinnedAt} className={o.pinnedAt ? "text-primary active:bg-muted" : "text-muted-foreground/70 hover:text-foreground active:bg-muted"} />}
    </div>
    <Suspense fallback={null}>
      <WaitingChips orgId={o.id} t={t} className="-mt-0.5 pr-3 pb-3 pl-[4.25rem]" />
    </Suspense>
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{t("dash.namaste", { name: me.user.name.split(" ")[0] })}</h1>
        {me.user.isPlatformAdmin && (
          <Link href="/platform" className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-3 text-xs font-semibold text-primary active:bg-muted">
            <ShieldCheck className="size-3.5" /> {t("onb.platformAdmin")}
          </Link>
        )}
      </div>

      {/* start or join another: always in sight, whatever the list below holds */}
      {live.length > 0 && <JoinOrCreate initial={joining ? (sp.new === "1" ? "create" : "join") : undefined} code={typeof sp.code === "string" ? sp.code.slice(0, 12) : undefined} />}

      {/* new here: the 3-minute "how to use" video */}
      {site.demoVideo && active.length === 0 && pending.length === 0 && (
        <DemoVideo
          src={site.demoVideo.src}
          poster={site.demoVideo.poster}
          source="onboarding"
          labels={{ title: t("demo.title"), desc: t("demo.desc", { min: site.demoVideo.minutes }), watch: t("demo.watch"), lang: t("demo.lang") }}
        />
      )}

      {/* invitations */}
      {invitations.length > 0 && (
        <section aria-label={t("onb.invitations")}>
          <SectionTitle>{t("onb.invitations")}</SectionTitle>
          <div className="flex flex-col gap-2">
            {invitations.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card ring-2 ring-amber-400/40">
                <OrgLogo logoUrl={i.organization?.logoUrl} className="rounded-xl">
                  <IconChip tone="amber">
                    <Mail />
                  </IconChip>
                </OrgLogo>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-semibold">{i.organization?.name ?? t("onb.aMandal")}</p>
                  <p className="text-xs text-muted-foreground">{i.invitedByName ? t("onb.invitedBy", { who: i.invitedByName, role: role(i.role) }) : t("onb.invitedAs", { role: role(i.role) })}</p>
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                  <ActionButton path={`/invitations/${i.id}/decline`} variant="ghost" successMessage={t("onb.declined")} className="flex-1 sm:flex-none">
                    {t("onb.decline")}
                  </ActionButton>
                  <ActionButton path={`/invitations/${i.id}/accept`} variant="default" successMessage={t("onb.welcome")} redirectTo={i.organization ? `/org/${i.organization._id}` : undefined} className="flex-1 sm:flex-none">
                    {t("onb.accept")}
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* the pinned one, or the one opened last: one tap back in, or straight to its everyday work */}
      {first && (
        <section aria-label={first.name} className="bg-hero overflow-hidden rounded-3xl shadow-lg shadow-indigo-950/20">
          <Link href={`/org/${first.id}`} className="flex items-center gap-3.5 p-5 pb-4 active:bg-white/5">
            <OrgLogo logoUrl={first.logoUrl} className="size-14 rounded-2xl">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold">{first.name.slice(0, 1).toUpperCase()}</span>
            </OrgLogo>
            <span className="min-w-0 flex-1">
              {first.pinnedAt ? (
                <span className="flex items-center gap-1 text-xs font-medium text-white/80">
                  <Pin className="size-3 fill-current" /> {t("onb.pinned")}
                </span>
              ) : (
                first.id === last && others.length > 0 && <span className="block text-xs font-medium text-white/75">{t("onb.last")}</span>
              )}
              <span className="font-display line-clamp-2 text-xl leading-tight font-bold">{first.name}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-white/80">
                {role(first.role)}
                {first.status === "pending" && <StatusBadge status="pending" />}
                <Suspense fallback={null}>
                  <Mine orgId={first.id} light t={t} />
                </Suspense>
              </span>
            </span>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold text-gold-foreground">
              <ArrowRight className="size-5" aria-label={t("onb.open")} />
            </span>
          </Link>
          <Suspense fallback={null}>
            <WaitingChips orgId={first.id} light t={t} className="px-4 pb-3" />
          </Suspense>
          <div className="flex gap-2 px-4 pb-4">
            {(first.role === "member"
              ? [{ href: `/org/${first.id}/my`, icon: <UserRound />, label: t("onb.mySavings") }]
              : [
                  { href: `/org/${first.id}/collect`, icon: <HandCoins />, label: t("onb.collect") },
                  { href: `/org/${first.id}/members`, icon: <Users />, label: t("onb.members") },
                ]
            ).map((x) => (
              <Link key={x.href} href={x.href} className="flex h-11 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-xl bg-white/15 px-2 text-sm font-semibold active:bg-white/25 [&_svg]:size-4 [&_svg]:shrink-0 max-sm:[&_svg]:hidden">
                {x.icon} <span className="truncate">{x.label}</span>
              </Link>
            ))}
            {first.role === "admin" && <CopyMandalButton orgId={first.id} name={first.name} className="h-11 rounded-xl bg-white/15 active:bg-white/25" />}
            {canPin && <PinButton orgId={first.id} name={first.name} pinned={!!first.pinnedAt} className={cn("h-11 rounded-xl bg-white/15 active:bg-white/25", first.pinnedAt && "text-gold")} />}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section aria-label={t("onb.others")}>
          <SectionTitle>{t("onb.others")}</SectionTitle>
          <MandalList
            items={others.map((o) => ({
              id: o.id,
              name: o.name,
              row: row(
                o,
                <Suspense fallback={null}>
                  <Mine orgId={o.id} t={t} />
                </Suspense>,
              ),
            }))}
          />
        </section>
      )}

      {closed.length > 0 && (
        <section aria-label={t("onb.waitingFor")}>
          <SectionTitle>{t("onb.waitingFor")}</SectionTitle>
          <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-amber-400/40">
            {closed.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-3.5 py-3">
                <OrgLogo logoUrl={o.logoUrl}>
                  <MemberAvatar name={o.name} />
                </OrgLogo>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{o.name}</span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="size-3 shrink-0" />
                    {o.membershipStatus === "pending" ? t("onb.waiting") : t("onb.orgStatus", { status: t(`status.${o.status}` as Key) })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {me.organizations.length === 0 && invitations.length === 0 && (
        <section className="flex items-start gap-3 rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">
          <IconChip tone="violet">
            <Sparkles />
          </IconChip>
          <div>
            <p className="font-semibold">{t("onb.noneYet")}</p>
            <p className="text-sm text-muted-foreground">{t("onb.noneYetDesc")}</p>
          </div>
        </section>
      )}
      {/* in no Mandal yet: the form itself is what they need */}
      {live.length === 0 && actions}

      <nav aria-label={t("go.more")} className={cn("grid gap-2.5", tiles.length === 3 ? "grid-cols-3" : tiles.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
        {tiles.map((x) => (
          <Link key={x.href} href={x.href} className={cn("flex items-center gap-2 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06] active:bg-muted", tiles.length > 1 && "flex-col text-center")}>
            <IconChip tone={x.tone}>{x.icon}</IconChip>
            <span className="text-[13px] leading-tight font-semibold">{x.title}</span>
          </Link>
        ))}
      </nav>

      {archived.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-1 text-sm font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
            <Archive className="size-4" />
            <span className="flex-1">{t("onb.closed", { n: archived.length })}</span>
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-1 divide-y overflow-hidden rounded-2xl bg-card/70 ring-1 ring-foreground/[0.06]">
            {archived.map((o) => (
              <li key={o.id}>{row(o)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** "Savings ₹6,000 · ₹400 to pay" for one Mandal; nothing where the person isn't a member themselves. */
/** "Join requests 2 · Payments to check 1 · New notifications 3": each one opens the screen where it is answered. */
async function WaitingChips({ orgId, t, light = false, className }: { orgId: string; t: T; light?: boolean; className?: string }) {
  const x = (await waiting()).find((i) => i._id === orgId);
  if (!x) return null;
  const base = `/org/${orgId}`;
  const chips = [
    { key: "joins", n: x.joins, icon: <UserPlus />, label: t("onb.wJoin"), href: `${base}/users` },
    { key: "payments", n: x.payments, icon: <ClipboardCheck />, label: t("onb.wPayments"), href: `${base}/collections?status=pending` },
    { key: "upadPayments", n: x.upadPayments, icon: <ClipboardCheck />, label: t("onb.wPayments"), href: `${base}/fund-loans` },
    { key: "upad", n: x.upadRequests, icon: <HandCoins />, label: t("onb.wUpad"), href: `${base}/fund-loans` },
    { key: "expenses", n: x.expenses, icon: <Receipt />, label: t("onb.wExpenses"), href: `${base}/expenses?status=pending` },
    { key: "loans", n: x.loans, icon: <Landmark />, label: t("onb.wLoans"), href: `${base}/loans?status=applied` },
    { key: "unread", n: x.unread, icon: <Bell />, label: t("onb.wUnread"), href: `${base}/notifications` },
  ].filter((c) => c.n > 0);
  if (!chips.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {chips.map((c) => (
        <Link
          key={c.key}
          href={c.href}
          className={cn(
            "flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold tabular-nums active:opacity-80 [&_svg]:size-3.5",
            // to answer: stands out; only to read: quieter
            c.key !== "unread" ? (light ? "bg-gold text-gold-foreground" : "bg-amber-500/15 text-warning-ink") : light ? "bg-white/20" : "bg-secondary text-primary",
          )}
        >
          {c.icon} {c.label} <span className={cn("-mr-1 grid h-5 min-w-5 place-items-center rounded-full px-1", c.key !== "unread" ? "bg-destructive text-white" : light ? "bg-white/25" : "bg-primary text-primary-foreground")}>{c.n}</span>
        </Link>
      ))}
    </div>
  );
}

async function Mine({ orgId, t, light = false }: { orgId: string; t: T; light?: boolean }) {
  const x = (await myHisab()).find((i) => i._id === orgId);
  if (!x?.linked) return null;
  const f = moneyFmt(x.currency);
  return (
    <>
      <span>· {t("onb.savings", { amount: f.short(x.savingsPaise ?? 0) })}</span>
      {(x.payNowPaise ?? 0) > 0 && <span className={cn("font-semibold", light ? "text-gold" : "text-destructive")}>· {t("onb.payNow", { amount: f.short(x.payNowPaise ?? 0) })}</span>}
    </>
  );
}
