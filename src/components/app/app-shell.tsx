"use client";

/**
 * Org app shell, split into small client pieces so the layout can render the frame
 * and {children} immediately while the session-dependent parts (org name, nav, user,
 * unread count) stream in behind their own <Suspense> boundaries.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, Suspense, use, useState, type ReactNode } from "react";
import { ListChecks, Calculator, FileText, ArrowDownToLine, ArrowUpFromLine, Bell, BarChart3, BookOpenCheck, BookText, CalendarDays, Building2, Vote, CalendarCheck, CalendarClock, Check, ChevronsUpDown, ChevronDown, ClipboardList, Ellipsis, FileBarChart, HandCoins, Heart, Info, Landmark, LayoutDashboard, Percent, PiggyBank, Banknote, Plus, Receipt, Search, Send, Sparkles, UserPlus, Settings, ShieldCheck, UserRound, Users, Wallet } from "lucide-react";
import { BottomSheet } from "@/components/app/bottom-sheet";
import { CurrencyProvider } from "@/components/app/currency";
import { PhoneFeel } from "@/components/app/phone-feel";
import { useScreen } from "@/components/app/screen-title";
import { ShellSearch } from "@/components/app/shell-search";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NavIcon, NavItem, QuickAction, QuickIcon } from "@/lib/nav";
import { hapticTap } from "@/lib/native-plugins";
import { TONE_CHIP, type Tone } from "@/lib/tones";
import { useT } from "@/i18n/client";
import { LanguageSwitcher } from "@/i18n/switcher";
import type { Lang } from "@/i18n/core";
import { logoutAction } from "@/app/actions/auth";
import { selectOrg } from "@/app/actions/api";
import { LogoutButton } from "@/components/app/logout-button";
import { OrgLogo } from "@/components/app/org-logo";
import { startNavigationProgress } from "@/components/app/navigation-progress";
import { UserAvatar } from "@/components/app/account-menu";
import { AppVersion } from "@/components/app/app-version";
import { BackButton } from "@/components/app/back-button";

const ICONS: Record<NavIcon, typeof Bell> = {
  dashboard: LayoutDashboard,
  my: UserRound,
  members: Users,
  schemes: CalendarClock,
  installments: ClipboardList,
  collections: HandCoins,
  loans: Landmark,
  expenses: Receipt,
  donations: Heart,
  accounts: Wallet,
  transactions: BookText,
  reports: FileBarChart,
  notifications: Bell,
  settings: Settings,
  users: ShieldCheck,
  audit: BookText,
  monthly: CalendarDays,
  interest: Percent,
  withdrawals: ArrowUpFromLine,
  cashbook: BookOpenCheck,
  fundloans: HandCoins,
  meetings: CalendarCheck,
  votes: Vote,
  collect: HandCoins,
  sheet: ClipboardList,
  insights: Sparkles,
  statement: FileText,
  routine: ListChecks,
  year: CalendarDays,
  calculator: Calculator,
  mandal: Building2,
};

const QUICK_ICONS: Record<QuickIcon, typeof Bell> = {
  collect: HandCoins,
  receive: ArrowDownToLine,
  give: Banknote,
  withdraw: ArrowUpFromLine,
  member: UserPlus,
  cash: Wallet,
  summary: BarChart3,
  pay: Send,
  request: HandCoins,
  statement: PiggyBank,
  meeting: CalendarCheck,
};

export interface ShellOrg {
  id: string;
  name: string;
  role: string;
  status: string;
  logoUrl?: string | null;
}

export interface ShellData {
  /** a platform admin looking in: nothing can be changed */
  viewing?: boolean;
  org: ShellOrg;
  orgs: ShellOrg[];
  nav: NavItem[];
  quick: QuickAction[];
  lang: Lang;
  user: { name: string; email: string; isPlatformAdmin: boolean };
  unread: number;
  currency?: string | null;
}

/* ------------------------------------------------------------------ frame + menu state */

const MenuCtx = createContext<{ open: boolean; setOpen: (o: boolean) => void }>({ open: false, setOpen: () => {} });

export function ShellFrame({ sidebar, mobileHeader, topbar, bottomNav, children }: { sidebar: ReactNode; mobileHeader: ReactNode; topbar: ReactNode; bottomNav: ReactNode; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <MenuCtx value={{ open, setOpen }}>
      <div data-appbar className="flex min-h-dvh w-full">
        <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-3 border-r bg-sidebar p-3 lg:flex">{sidebar}</aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-1 border-b pt-[env(safe-area-inset-top)] border-border/60 bg-background/85 pr-2 pl-3 backdrop-blur-md lg:hidden">{mobileHeader}</header>
          <div className="no-print hidden h-12 items-center justify-end gap-2 border-b border-border/60 bg-background/70 px-6 backdrop-blur lg:flex">{topbar}</div>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:pt-6 lg:pb-10">{children}</main>
        </div>
        <nav
          data-bottom-bar
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_oklch(0.3_0.08_278/0.18)] backdrop-blur-md lg:hidden"
          aria-label={t("mem.quick")}
        >
          <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-end px-1">{bottomNav}</div>
        </nav>
        <Suspense fallback={null}>
          <PhoneFeel />
        </Suspense>
      </div>
    </MenuCtx>
  );
}

/* ------------------------------------------------------------------ pieces */

function isActive(pathname: string, href: string, base: string) {
  return href === base ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
}

/** Of several screens inside one another (My hisab › My upad), only the closest one is "here". */
function closest(pathname: string, items: NavItem[], base: string) {
  return items.filter((i) => isActive(pathname, i.href, base)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

function NavLinks({ items, base }: { items: NavItem[]; base: string }) {
  const pathname = usePathname();
  const t = useT();
  const list = items.filter((i) => !i.phone);
  const here = closest(pathname, list, base);
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {list.map((it, idx) => {
        const Icon = ICONS[it.icon];
        const firstMore = it.more && !list[idx - 1]?.more;
        const active = it.href === here;
        return (
          <div key={it.href} className="contents">
          {firstMore && <div className="mt-4 px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{t("nav.moreTools")}</div>}
          <Link
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground lg:py-2",
              active && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground",
            )}
          >
            <Icon className={cn("size-[1.125rem] shrink-0", active ? "text-primary" : "opacity-70")} />
            {it.label}
          </Link>
          </div>
        );
      })}
    </nav>
  );
}

function OrgSwitcher({ current, orgs, isPlatformAdmin, viewing = false, bar = false }: { viewing?: boolean; current: ShellOrg; orgs: ShellOrg[]; isPlatformAdmin: boolean; /** in the phone's top bar */ bar?: boolean }) {
  const router = useRouter();
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className={cn("h-auto gap-2 rounded-xl text-left md:h-auto", bar ? "max-w-full min-w-0 shrink justify-start px-1 py-1" : "w-full justify-between px-2 py-2")} />}>
        <span className="flex min-w-0 items-center gap-2">
          <OrgAvatar name={current.name} logoUrl={current.logoUrl} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{current.name}</span>
            <span className="block text-xs text-muted-foreground">{roleLabel(t, viewing ? "viewer" : current.role)}</span>
          </span>
        </span>
        {bar ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronsUpDown className="size-4 text-muted-foreground" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("shell.organizations")}</DropdownMenuLabel>
          {orgs.map((o) => (
            <DropdownMenuItem
              key={o.id}
              onClick={async () => {
                if (o.id === current.id) return;
                startNavigationProgress();
                await selectOrg(o.id);
                router.push(`/org/${o.id}`);
              }}
            >
              {o.logoUrl ? <OrgAvatar name={o.name} logoUrl={o.logoUrl} className="size-5 rounded-md" /> : <Building2 />}
              <span className="flex-1 truncate">{o.name}</span>
              {o.id === current.id && <Check />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/onboarding" />}>
          <Plus /> {t("shell.createOrJoin")}
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/personal" />}>
          <PiggyBank /> {t("ph.open")}
        </DropdownMenuItem>
        {isPlatformAdmin && (
          <DropdownMenuItem
            onClick={() => {
              startNavigationProgress();
              router.push("/platform");
            }}
          >
            <ShieldCheck /> {t("shell.platformAdmin")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The Mandal's logo when it has one, otherwise its first letter. */
function OrgAvatar({ name, logoUrl, className }: { name: string; logoUrl?: string | null; className?: string }) {
  return (
    <OrgLogo logoUrl={logoUrl} className={cn("size-9 rounded-xl shadow-sm", className)}>
      <span className={cn("bg-hero flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold shadow-sm", className)}>{name.slice(0, 1).toUpperCase()}</span>
    </OrgLogo>
  );
}

/** Personal Hisab lives outside every Mandal: one link to it from any Mandal's menu. */
function PersonalLink() {
  const t = useT();
  return (
    <Link href="/personal" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground lg:py-2">
      <PiggyBank className="size-[1.125rem] shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span className="min-w-0">
        <span className="block font-medium">{t("ph.open")}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{t("ph.openDesc")}</span>
      </span>
    </Link>
  );
}

function UserMenu({ user }: { user: { name: string; email: string } }) {
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <LanguageSwitcher className="self-start" />
    <div className="flex items-center gap-2">
      <Link href="/account" className="min-w-0 flex-1 rounded-lg px-1 py-1 hover:bg-sidebar-accent">
        <span className="block truncate text-sm font-medium">{user.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
      </Link>
      <form action={logoutAction} data-track="logout">
        <LogoutButton size="icon-sm" iconOnly />
      </form>
    </div>
    </div>
  );
}

const roleLabel = (t: ReturnType<typeof useT>, role: string) => (role === "admin" || role === "manager" || role === "member" || role === "viewer" ? t(`shell.roles.${role}`) : role);

/** Computer: the menu down the left side. (Phones: the bottom bar and its More sheet.) */
export function SidebarContent({ data }: { data: ShellData }) {
  return (
    <>
      <OrgSwitcher current={data.org} orgs={data.orgs} isPlatformAdmin={data.user.isPlatformAdmin} viewing={data.viewing} />
      {/* overscroll-contain: scrolling the menu to its end must not carry on and scroll the page behind it (Safari trackpad momentum) */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <NavLinks items={data.nav} base={`/org/${data.org.id}`} />
      </div>
      <PersonalLink />
      <UserMenu user={data.user} />
      <AppVersion />
    </>
  );
}

function Bell_({ href, unread, small }: { href: string; unread: number; small?: boolean }) {
  const t = useT();
  return (
    <Link href={href} aria-label={unread ? t("shell.notificationsUnread", { n: unread }) : t("shell.notifications")} className="relative rounded-full p-2.5 hover:bg-muted">
      <Bell className={small ? "size-4" : "size-5"} />
      {unread > 0 &&
        (small ? (
          <span className="absolute -top-0.5 -right-0.5 rounded-full bg-destructive px-1 text-[10px] leading-4 text-white">{unread > 9 ? "9+" : unread}</span>
        ) : (
          <span className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white ring-2 ring-background">{unread > 9 ? "9+" : unread}</span>
        ))}
    </Link>
  );
}

/** Personal Hisab from inside any Mandal: one tap, next to the bell. */
function PersonalButton({ label = false }: { label?: boolean }) {
  const t = useT();
  return (
    <Link href="/personal" aria-label={t("ph.open")} className="flex items-center gap-1.5 rounded-full p-2.5 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300">
      <PiggyBank className={label ? "size-4" : "size-5"} />
      {label && <span className="text-sm font-medium">{t("ph.open")}</span>}
    </Link>
  );
}

/**
 * Phones, top bar. Home: the Mandal (tap to switch), search, Personal Hisab and the bell.
 * Every other screen: back, the screen's name, ⓘ what it is for, search.
 */
export function MobileHeaderContent({ data }: { data: ShellData }) {
  const t = useT();
  const pathname = usePathname();
  const screen = useScreen();
  const [searching, setSearching] = useState(false);
  const [help, setHelp] = useState(false);
  const base = `/org/${data.org.id}`;
  // the bottom-bar tabs are top-level screens: no back there
  const tabs = data.nav.filter((n) => n.primary).map((n) => n.href);
  // until the page says its name: the menu's name for it (or for the list it belongs to)
  const nearest = data.nav.filter((n) => n.href !== base && isActive(pathname, n.href, base)).sort((a, b) => b.href.length - a.href.length)[0];
  const canSearch = data.nav.some((n) => n.icon === "members");
  const home = pathname === base;
  return (
    <>
      <BackButton hide={tabs} swipe className="-ml-2" />
      <div className="min-w-0 flex-1">
        {home ? (
          <OrgSwitcher bar current={data.org} orgs={data.orgs} isPlatformAdmin={data.user.isPlatformAdmin} viewing={data.viewing} />
        ) : (
          <div className="flex min-w-0 items-center gap-0.5">
            <span className="min-w-0">
              <span className="block truncate text-[1.0625rem] leading-tight font-bold" aria-hidden>
                {screen?.title ?? nearest?.label ?? data.org.name}
              </span>
              <span className="block truncate text-[11px] leading-tight text-muted-foreground">{data.org.name}</span>
            </span>
            {screen?.help && (
              <button type="button" onClick={() => setHelp(true)} aria-label={t("go.help")} className="shrink-0 rounded-full p-2 text-muted-foreground active:bg-muted">
                <Info className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>
      {canSearch && (
        <button type="button" onClick={() => setSearching(true)} aria-label={t("go.search")} aria-haspopup="dialog" className="rounded-full p-2.5 active:bg-muted">
          <Search className="size-5" />
        </button>
      )}
      {home && <PersonalButton />}
      {(home || !canSearch) && <Bell_ href={`${base}/notifications`} unread={data.unread} />}
      {canSearch && (
        <CurrencyProvider currency={data.currency}>
          <ShellSearch orgId={data.org.id} nav={data.nav} canCollect={data.quick.some((a) => a.key === "collect")} open={searching} onOpenChange={setSearching} />
        </CurrencyProvider>
      )}
      <BottomSheet open={help && !!screen?.help} onOpenChange={setHelp} title={screen?.title ?? ""}>
        <p className="pb-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{screen?.help}</p>
      </BottomSheet>
    </>
  );
}

export function TopbarContent({ data }: { data: ShellData }) {
  return (
    <>
      <BackButton label className="mr-auto -ml-2" />
      {data.org.status !== "active" && <span className="mr-auto rounded-md bg-warning/20 px-2 py-0.5 text-xs font-medium capitalize">Organization {data.org.status}</span>}
      <PersonalButton label />
      <Bell_ href={`/org/${data.org.id}/notifications`} unread={data.unread} small />
    </>
  );
}

export function BottomNavContent({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const t = useT();
  const { open, setOpen } = use(MenuCtx);
  const [quickOpen, setQuickOpen] = useState(false);
  const base = `/org/${data.org.id}`;
  const hasQuick = data.quick.some((a) => a.key !== "summary");
  const primary = data.nav.filter((n) => n.primary).slice(0, hasQuick ? 3 : 4);
  const here = closest(pathname, primary, base);
  const onTab = !!here;
  const look = (active: boolean) => cn("group flex h-full w-full min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground", active && "font-semibold text-primary");
  const pill = (active: boolean) => cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active ? "bg-secondary" : "group-active:bg-muted");
  const tab = (it: NavItem) => {
    const Icon = ICONS[it.icon];
    const active = it.href === here;
    return (
      <Link
        key={it.href}
        href={it.href}
        onClick={() => {
          hapticTap();
          // already there: back to the top of the list, as in other apps
          if (pathname === it.href) window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        className={look(active)}
        aria-current={active ? "page" : undefined}
      >
        <span className={pill(active)}>
          <Icon className="size-5" />
        </span>
        <span className="max-w-full truncate px-0.5">{it.short ?? it.label.split(" ")[0]}</span>
      </Link>
    );
  };
  const more = (
    <button
      key="more"
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        hapticTap();
        setOpen(true);
      }}
      className={look(!onTab)}
    >
      <span className={pill(!onTab)}>
        <Ellipsis className="size-5" />
      </span>
      {t("go.more")}
    </button>
  );
  const slots: ReactNode[] = primary.map(tab);
  while (slots.length < (hasQuick ? 3 : 4)) slots.push(<span key={`gap${slots.length}`} />);
  slots.push(more);
  return (
    <>
      {hasQuick ? slots.slice(0, 2) : slots}
      {hasQuick && (
        <div className="flex h-full items-start justify-center">
          <button
            type="button"
            onClick={() => {
              hapticTap();
              setQuickOpen(true);
            }}
            aria-label={t("shell.quickActions")}
            aria-haspopup="dialog"
            className="bg-hero -mt-5 flex size-14 items-center justify-center rounded-2xl shadow-lg shadow-indigo-950/35 ring-4 ring-background transition-transform active:scale-95 [&_svg]:text-gold"
          >
            <Plus className="size-7" strokeWidth={2.5} />
          </button>
        </div>
      )}
      {hasQuick && slots.slice(2, 4)}
      <BottomSheet open={quickOpen} onOpenChange={setQuickOpen} title={t("shell.whatToDo")}>
        <QuickGrid actions={data.quick.filter((a) => a.key !== "summary")} onPick={() => setQuickOpen(false)} />
      </BottomSheet>
      <BottomSheet open={open} onOpenChange={setOpen} title={t("go.more")} className="bg-background">
        <MoreSheet data={data} close={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

const MORE_TONE: Partial<Record<NavIcon, Tone>> = { routine: "emerald", fundloans: "orange", collect: "indigo", sheet: "violet", insights: "amber", withdrawals: "rose", cashbook: "emerald", reports: "violet", meetings: "sky", votes: "violet", my: "emerald", users: "sky", notifications: "amber", monthly: "indigo", collections: "sky", statement: "violet", year: "pink", calculator: "amber", mandal: "indigo", interest: "pink", expenses: "pink", donations: "rose" };

/** The same for a member: everything about their own hisab first. */
const MEMBER_GROUPS: { title: "mine.myHisab" | "go.gMandal"; icons: NavIcon[] }[] = [
  { title: "mine.myHisab", icons: ["my", "monthly", "fundloans", "collections", "statement", "year", "calculator"] },
  { title: "go.gMandal", icons: ["mandal", "meetings", "votes", "notifications", "audit"] },
];

/** The More sheet's cards. Anything not named here (or seldom used) goes under "More tools". */
const MORE_GROUPS: { title: "go.gMoney" | "go.gMandal" | "go.gManage"; icons: NavIcon[] }[] = [
  { title: "go.gMoney", icons: ["collect", "routine", "fundloans", "withdrawals", "cashbook"] },
  { title: "go.gMandal", icons: ["sheet", "insights", "reports", "meetings", "votes"] },
  { title: "go.gManage", icons: ["my", "users", "notifications", "settings"] },
];

/** Phones: every other screen, grouped in cards; then Personal Hisab, the person's Mandals, and their account. */
function MoreSheet({ data, close }: { data: ShellData; close: () => void }) {
  const t = useT();
  const pathname = usePathname();
  const base = `/org/${data.org.id}`;
  const shown = new Set(data.nav.filter((n) => n.primary).slice(0, data.quick.length > 0 ? 3 : 4).map((n) => n.href));
  const member = data.org.role === "member";
  // a member's few screens are all listed, the ones in the bottom bar too: nothing to hunt for
  const rest = data.nav.filter((n) => (member ? n.href !== base : !shown.has(n.href)));
  const here = closest(pathname, data.nav, base);
  const groups = (member ? MEMBER_GROUPS : MORE_GROUPS).map((g) => ({ title: t(g.title), items: g.icons.flatMap((i) => rest.filter((n) => n.icon === i && !n.more)) })).filter((g) => g.items.length > 0);
  const placed = new Set(groups.flatMap((g) => g.items.map((n) => n.href)));
  let extra = rest.filter((n) => !placed.has(n.href));
  // only a few (a member's menu): nothing worth folding away
  if (extra.length <= 3 && groups.length > 0) {
    groups[groups.length - 1].items.push(...extra);
    extra = [];
  }
  const [all, setAll] = useState(extra.some((n) => isActive(pathname, n.href, base)));
  const card = "shrink-0 rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.05]";
  const tiles = (items: NavItem[]) => (
    <div className="grid grid-cols-4 gap-y-1">
      {items.map((it) => {
        const Icon = ICONS[it.icon];
        const active = it.href === here;
        return (
          <Link key={it.href} href={it.href} onClick={close} aria-current={active ? "page" : undefined} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 py-2 text-center active:bg-muted">
            {/* where the person is now: a ring on its icon, not a block of colour */}
            <span className={cn("flex size-11 items-center justify-center rounded-[14px]", TONE_CHIP[MORE_TONE[it.icon] ?? "slate"], active && "ring-2 ring-primary ring-offset-2 ring-offset-card")}>
              <Icon className="size-5" />
            </span>
            <span className={cn("line-clamp-2 w-full text-[11.5px] leading-tight font-medium break-words", active && "font-bold text-primary")}>{it.label}</span>
          </Link>
        );
      })}
    </div>
  );
  const place = (href: string, icon: ReactNode, tone: Tone, title: string, sub: string) => (
    <Link href={href} onClick={close} className={cn(card, "flex min-w-0 items-center gap-2.5 p-3 active:bg-muted")}>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[1.125rem]", TONE_CHIP[tone])}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="line-clamp-2 text-[11px] leading-tight text-muted-foreground">{sub}</span>
      </span>
    </Link>
  );
  return (
    <div className="scrollbar-none -mx-4 flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-1">
      {groups.map((g) => (
        <nav key={g.title} aria-label={g.title} className={cn(card, "px-2 pt-3 pb-1.5")}>
          <h3 className="px-2 pb-1 text-xs font-semibold text-muted-foreground">{g.title}</h3>
          {tiles(g.items)}
        </nav>
      ))}
      {extra.length > 0 && (
        <nav aria-label={t("nav.moreTools")} className={cn(card, "px-2")}>
          <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="flex h-12 w-full items-center gap-2 px-2 text-left text-sm font-semibold">
            <span className="flex-1">{t("nav.moreTools")}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">{extra.length}</span>
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", all && "rotate-180")} />
          </button>
          {all && <div className="pb-1.5">{tiles(extra)}</div>}
        </nav>
      )}
      <div className="grid shrink-0 grid-cols-2 gap-3">
        {place("/onboarding", <Building2 />, "indigo", t("go.myMandals"), t("go.mandalsSub"))}
        {place("/personal", <PiggyBank />, "emerald", t("ph.open"), t("go.personalSub"))}
        {data.user.isPlatformAdmin && <div className="col-span-2 grid">{place("/platform", <ShieldCheck />, "slate", t("shell.platformAdmin"), data.user.email)}</div>}
      </div>
      {/* the account: opens a page outside the Mandal, so the sheet closes behind it */}
      <div className={cn(card, "flex flex-col gap-3 p-3")}>
        <div className="flex items-center gap-3">
          <Link href="/account" onClick={close} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl active:bg-muted">
            <UserAvatar name={data.user.name} className="size-10 text-sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{data.user.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{t("shell.account")}</span>
            </span>
          </Link>
          <form action={logoutAction} data-track="logout">
            <LogoutButton size="icon-sm" iconOnly className="text-muted-foreground" />
          </form>
        </div>
        <LanguageSwitcher compact className="flex w-full [&>button]:min-h-9 [&>button]:flex-1" />
      </div>
      <AppVersion />
    </div>
  );
}

/** Colourful shortcut tiles — the phone "+" sheet and the dashboard share them. */
export function QuickGrid({ actions, onPick, className, compact = false }: { actions: QuickAction[]; onPick?: () => void; className?: string; /** home: four in a row, no card around each */ compact?: boolean }) {
  return (
    <div className={cn(compact ? "grid grid-cols-4 gap-y-1 rounded-2xl bg-card px-1 py-2 shadow-card ring-1 ring-foreground/[0.06] lg:grid-cols-8" : "grid grid-cols-3 gap-2.5", className)}>
      {actions.map((a) => {
        const Icon = QUICK_ICONS[a.icon];
        return (
          <Link
            key={a.key}
            href={a.href}
            onClick={onPick}
            data-track="quick_action"
            data-track-action={a.key}
            className={cn("flex min-w-0 flex-col items-center rounded-2xl text-center transition-transform active:scale-[0.97]", compact ? "gap-1.5 px-1 py-2 hover:bg-muted/60" : "gap-2 bg-card px-1.5 py-3.5 shadow-card ring-1 ring-foreground/[0.06]")}
          >
            <span className={cn("flex size-12 items-center justify-center rounded-2xl", TONE_CHIP[a.tone])}>
              <Icon className="size-6" />
            </span>
            <span className={cn("leading-tight font-semibold", compact ? "text-xs" : "text-[13px]")}>{a.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
