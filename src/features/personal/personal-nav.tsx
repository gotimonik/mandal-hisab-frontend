"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useState, useTransition, type ReactNode } from "react";
import { logoutAction } from "@/app/actions/auth";
import { UserAvatar, type AccountUser } from "@/components/app/account-menu";
import { BarChart3, BellRing, BookOpen, BookText, Building2, Calculator, ScanLine, CalendarDays, CalendarRange, PiggyBank, ChevronDown, Ellipsis, HandCoins, Home, Landmark, LayoutDashboard, Layers, ListOrdered, Loader2, Lock, LogOut, Milk, Plus, Settings, Sparkles, Tags, Target, UsersRound, Wallet } from "lucide-react";
import { AppShortcuts } from "@/components/app/app-shortcuts";
import { BottomSheet } from "@/components/app/bottom-sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { hapticTap } from "@/lib/native-plugins";
import { cn } from "@/lib/utils";
import { TONE_CHIP, type Tone } from "@/lib/tones";
import { usePersonalStore } from "./offline/store";
import { useT } from "@/i18n/client";
import type { Key, T } from "@/i18n/core";
import { NewEntryDialog, useAddAnother, type Another, type Book, type EntryDefaults } from "./entry-dialog";
import type { ManualType } from "./types";

/** Every Personal Hisab page, in menu order. */
export const SECTIONS: { href: string; key: string; icon: typeof Wallet; tone: Tone }[] = [
  { href: "/personal", key: "overview", icon: LayoutDashboard, tone: "indigo" },
  { href: "/personal/udhar", key: "udhar", icon: HandCoins, tone: "violet" },
  { href: "/personal/household", key: "household", icon: Milk, tone: "sky" },
  { href: "/personal/entries", key: "entries", icon: ListOrdered, tone: "sky" },
  { href: "/personal/report", key: "report", icon: BarChart3, tone: "violet" },
  { href: "/personal/wallets", key: "wallets", icon: Wallet, tone: "emerald" },
  { href: "/personal/budgets", key: "budgets", icon: Target, tone: "rose" },
  { href: "/personal/goals", key: "goals", icon: PiggyBank, tone: "violet" },
  { href: "/personal/occasions", key: "occasions", icon: Sparkles, tone: "amber" },
  { href: "/personal/reminders", key: "reminders", icon: BellRing, tone: "amber" },
  { href: "/personal/year", key: "year", icon: CalendarRange, tone: "indigo" },
  { href: "/personal/tools", key: "tools", icon: Calculator, tone: "sky" },
  { href: "/personal/categories", key: "categories", icon: Tags, tone: "orange" },
];
const isActive = (path: string, href: string) => (href === "/personal" ? path === href : path === href || path.startsWith(`${href}/`));

/** On a computer: the five pages used most as tabs, the rest under "More" — one tidy row. */
const MAIN_TABS = ["overview", "entries", "udhar", "household", "report"];
const MORE_LINKS: { href: string; key: string; icon: typeof Wallet }[] = [
  { href: "/personal/wallets", key: "wallets", icon: Wallet },
  { href: "/personal/budgets", key: "budgets", icon: Target },
  { href: "/personal/goals", key: "goals", icon: PiggyBank },
  { href: "/personal/loans", key: "loans", icon: Landmark },
  { href: "/personal/occasions", key: "occasions", icon: Sparkles },
  { href: "/personal/reminders", key: "reminders", icon: BellRing },
  { href: "/personal/categories", key: "categories", icon: Tags },
  { href: "/personal/year", key: "year", icon: CalendarRange },
  { href: "/personal/tools", key: "tools", icon: Calculator },
  { href: "/personal/passbook", key: "passbook", icon: BookText },
  { href: "/personal/books", key: "books", icon: BookOpen },
  { href: "/personal/spend", key: "spend", icon: HandCoins },
  { href: "/personal/week", key: "week", icon: CalendarDays },
  { href: "/personal/family", key: "family", icon: UsersRound },
  { href: "/personal/shared", key: "shared", icon: ScanLine },
];

function TopTabs() {
  const t = useT();
  const path = usePathname();
  const label = (key: string) => pageName(t, key);
  const inMore = MORE_LINKS.find((l) => isActive(path, l.href));
  const item = "flex h-10 items-center gap-2 rounded-xl px-3.5 text-[0.9375rem] font-semibold transition-colors [&_svg]:size-[1.125rem]";
  return (
    <nav aria-label={t("ph.title")} className="mb-3 hidden min-w-0 items-center gap-1 rounded-2xl bg-card p-1 ring-1 ring-border lg:flex">
      {MAIN_TABS.map((k) => SECTIONS.find((s) => s.key === k)!).map((s) => {
        const active = isActive(path, s.href);
        const Icon = s.icon;
        return (
          <Link key={s.href} href={s.href} aria-current={active ? "page" : undefined} className={cn(item, active ? "bg-forest text-white shadow-sm [&_svg]:text-gold" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <Icon />
            {t(`ph.tabs.${s.key}` as Key)}
          </Link>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(item, inMore ? "bg-forest text-white shadow-sm [&_svg]:text-gold" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
          {inMore ? (
            <>
              <inMore.icon />
              {label(inMore.key)}
            </>
          ) : (
            <>
              <Ellipsis />
              {t("ph.short.more")}
            </>
          )}
          <ChevronDown className="size-4! opacity-70" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 p-1.5">
          {MORE_LINKS.map((l) => (
            <DropdownMenuItem key={l.href} render={<Link href={l.href} />} className={cn("h-11 gap-3 rounded-lg px-2.5 text-[0.9375rem] font-medium", isActive(path, l.href) && "bg-accent font-semibold")}>
              <l.icon className="size-[1.125rem]! text-muted-foreground" />
              {label(l.key)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

/** The More sheet's cards (keys of SECTIONS, plus two more pages). */
const MORE_GROUPS: { title: Key; keys: string[] }[] = [
  { title: "ph.more.money", keys: ["entries", "wallets", "report", "passbook", "udhar", "household", "categories", "spend", "family", "week", "year", "shared"] },
  { title: "ph.more.plan", keys: ["loans", "budgets", "goals", "reminders", "occasions", "tools", "books"] },
];
const PAGES: { href: string; key: string; icon: typeof Wallet; tone: Tone }[] = [...SECTIONS, { href: "/personal/passbook", key: "passbook", icon: BookText, tone: "slate" }, { href: "/personal/books", key: "books", icon: BookOpen, tone: "emerald" }, { href: "/personal/shared", key: "shared", icon: ScanLine, tone: "sky" }, { href: "/personal/week", key: "week", icon: CalendarDays, tone: "emerald" }, { href: "/personal/spend", key: "spend", icon: HandCoins, tone: "amber" }, { href: "/personal/family", key: "family", icon: UsersRound, tone: "rose" }, { href: "/personal/loans", key: "loans", icon: Landmark, tone: "indigo" }];
const pageName = (t: T, key: string) => (key === "passbook" ? t("ph.passbook.title") : key === "books" ? t("ph.books.title") : key === "shared" ? t("shot.tile") : key === "loans" ? t("ploan.title") : key === "spend" ? t("safe.tile") : key === "family" ? t("fam.title") : key === "week" ? t("pweek.title") : t(`ph.tabs.${key}` as Key));

/** Personal Hisab pages as icons, four in a row (the More sheet and the home page). */
export function PageTiles({ keys, onPick, label }: { keys: string[]; onPick?: () => void; label: string }) {
  const t = useT();
  const path = usePathname();
  return (
    <nav aria-label={label} className="grid grid-cols-4 gap-y-1">
      {keys.map((k) => {
        const p = PAGES.find((x) => x.key === k)!;
        const active = isActive(path, p.href);
        return (
          <Link key={k} href={p.href} onClick={onPick} aria-current={active ? "page" : undefined} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 py-2 text-center hover:bg-muted/60 active:bg-muted">
            <span className={cn("flex size-11 items-center justify-center rounded-[14px]", TONE_CHIP[p.tone], active && "ring-2 ring-primary ring-offset-2 ring-offset-card")}>
              <p.icon className="size-5" />
            </span>
            <span className={cn("line-clamp-2 w-full text-xs leading-tight font-semibold break-words", active && "text-primary")}>{pageName(t, k)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Phones: Home · Entries · ＋ · Udhar · More, always at the bottom. ＋ opens "add money in / out" straight away. */
export function BottomBar({ book, user }: { book: Book; user?: AccountUser }) {
  const t = useT();
  const path = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [entryType, setEntryType] = useState<ManualType | null>(null);
  const [defaults, setDefaults] = useState<EntryDefaults | undefined>();
  const another = useCallback((d: Another) => {
    setDefaults({ date: d.date, walletId: d.walletId });
    setEntryType(d.type);
  }, []);
  useAddAnother(another);
  const close = () => setMoreOpen(false);
  const card = "shrink-0 rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.05]";
  const tab = (href: string, label: string, Icon: typeof Wallet) => {
    const active = isActive(path, href);
    return (
      <Link
        key={href}
        href={href}
        onClick={() => {
          hapticTap();
          if (path === href) window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        aria-current={active ? "page" : undefined}
        className={cn("group flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground", active && "text-primary")}>
        <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors", active ? "bg-secondary" : "group-active:bg-muted")}>
          <Icon className="size-6" />
        </span>
        <span className="max-w-full truncate px-0.5">{label}</span>
      </Link>
    );
  };
  const moreActive = !["/personal", "/personal/udhar", "/personal/entries"].some((h) => isActive(path, h));
  return (
    <>
      <div data-bottom-bar className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        <nav aria-label={t("ph.title")} className="mx-auto grid h-[4.5rem] max-w-md grid-cols-5 items-end px-1 pb-1">
          {tab("/personal", t("ph.short.home"), Home)}
          {tab("/personal/entries", t("ph.short.entries"), ListOrdered)}
          <div className="flex h-full items-start justify-center">
            <button type="button" onClick={() => {
                setDefaults(undefined);
                setEntryType("expense");
              }} aria-label={t("ph.addEntry")} aria-haspopup="dialog" className="-mt-6 flex size-[3.75rem] items-center justify-center rounded-[20px] bg-hero text-gold shadow-lg shadow-indigo-950/35 ring-4 ring-card [&_svg]:text-gold transition-transform active:scale-95">
              <Plus className="size-8" strokeWidth={2.5} />
            </button>
          </div>
          {tab("/personal/udhar", t("ph.tabs.udhar"), HandCoins)}
          <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground", moreActive && "text-primary")}>
            <span className={cn("flex h-8 w-14 items-center justify-center rounded-full", moreActive && "bg-secondary")}>
              <Ellipsis className="size-6" />
            </span>
            {t("ph.short.more")}
          </button>
        </nav>
      </div>

      <BottomSheet open={moreOpen} onOpenChange={setMoreOpen} title={t("ph.short.more")}>
        <div className="scrollbar-none -mx-4 flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-1">
          {MORE_GROUPS.map((g) => (
            <section key={g.title} className={cn(card, "px-2 pt-3 pb-1.5")}>
              <h3 className="px-2 pb-1 text-xs font-semibold text-muted-foreground">{t(g.title)}</h3>
              <PageTiles keys={g.keys} onPick={close} label={t(g.title)} />
            </section>
          ))}
          <div className="grid grid-cols-2 gap-3">
            {[
              { href: "/onboarding", icon: <Building2 />, title: t("ph.backToMandals"), tone: "violet" as const },
              { href: "/my-mandals", icon: <Layers />, title: t("ph.myMandals.title"), sub: t("ph.more.mandalsHint"), tone: "sky" as const },
            ].map((x) => (
              <Link key={x.href} href={x.href} onClick={close} className={cn(card, "flex min-w-0 items-center gap-2.5 p-3 active:bg-muted")}>
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[1.125rem]", TONE_CHIP[x.tone])}>{x.icon}</span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm leading-tight font-semibold">{x.title}</span>
                  {x.sub && <span className="line-clamp-2 text-[11px] leading-tight text-muted-foreground">{x.sub}</span>}
                </span>
              </Link>
            ))}
          </div>
          {/* who is signed in → their account, language and lock; sign out beside it */}
          <div className={cn(card, "flex items-center p-1.5")}>
            <Link href="/account" onClick={close} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-1.5 active:bg-muted">
              {user ? (
                <UserAvatar name={user.name} className="size-10 text-sm" />
              ) : (
                <span className={cn("flex size-10 items-center justify-center rounded-xl", TONE_CHIP.slate)}>
                  <Settings className="size-5" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{user?.name ?? t("ph.more.settings")}</span>
                <span className="block truncate text-xs text-muted-foreground">{t("ph.more.account")}</span>
              </span>
            </Link>
            {user && <SignOutButton />}
          </div>
        </div>
      </BottomSheet>

      <NewEntryDialog book={book} type={entryType} defaults={defaults} onClose={() => setEntryType(null)} />
    </>
  );
}

function SignOutButton() {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} data-track="logout" aria-label={pending ? t("shell.signingOut") : t("shell.signOut")} onClick={() => start(() => logoutAction())} className="flex size-12 shrink-0 items-center justify-center rounded-xl text-destructive active:bg-destructive/10 disabled:opacity-60">
      {pending ? <Loader2 className="size-5 animate-spin" /> : <LogOut className="size-5" />}
    </button>
  );
}

/** "Only you can see this" — not on the payment screenshot page, where a payment can go to a Mandal. */
function PrivateNote() {
  const t = useT();
  const family = usePersonalStore().book?.family;
  if (usePathname() === "/personal/shared") return null;
  return (
    <p className="no-print mt-6 flex justify-center items-center gap-1.5 px-1 text-xs text-muted-foreground">
      <Lock className="size-3.5 shrink-0" /> {t(family ? "fam.private" : "ph.private")}
    </p>
  );
}

/** Around every Personal Hisab page: tabs (desktop) or the bottom bar (phones), and the privacy note. */
export function PersonalShell({ switcher, bottomBar, children }: { switcher?: ReactNode; bottomBar: ReactNode; children: ReactNode }) {
  return (
    <div className="pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="lg:flex lg:flex-wrap lg:items-center lg:gap-3">
        {switcher}
        <TopTabs />
      </div>
      {children}
      {/* said once, at the end: the page starts with the money */}
      <PrivateNote />
      <AppShortcuts />
      {bottomBar}
    </div>
  );
}
