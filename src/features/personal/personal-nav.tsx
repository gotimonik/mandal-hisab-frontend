"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { logoutAction } from "@/app/actions/auth";
import { UserAvatar, type AccountUser } from "@/components/app/account-menu";
import { BarChart3, BellRing, BookOpen, BookText, Building2, Calculator, CalendarDays, CalendarRange, PiggyBank, ChevronDown, ChevronRight, Ellipsis, HandCoins, Home, LayoutDashboard, Layers, ListOrdered, Loader2, Lock, LogOut, Milk, Plus, Settings, Sparkles, Tags, Target, UserRoundPlus, Wallet, X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconChip } from "@/components/app/bits";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n/core";
import { NewEntryDialog, type Book } from "./entry-dialog";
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
const MAIN_TABS = ["overview", "udhar", "household", "entries", "report"];
const MORE_LINKS: { href: string; key: string; icon: typeof Wallet }[] = [
  { href: "/personal/wallets", key: "wallets", icon: Wallet },
  { href: "/personal/budgets", key: "budgets", icon: Target },
  { href: "/personal/goals", key: "goals", icon: PiggyBank },
  { href: "/personal/occasions", key: "occasions", icon: Sparkles },
  { href: "/personal/reminders", key: "reminders", icon: BellRing },
  { href: "/personal/categories", key: "categories", icon: Tags },
  { href: "/personal/year", key: "year", icon: CalendarRange },
  { href: "/personal/tools", key: "tools", icon: Calculator },
  { href: "/personal/passbook", key: "passbook", icon: BookText },
  { href: "/personal/books", key: "books", icon: BookOpen },
];

function TopTabs() {
  const t = useT();
  const path = usePathname();
  const label = (key: string) => (key === "passbook" ? t("ph.passbook.title") : key === "books" ? t("ph.books.title") : t(`ph.tabs.${key}` as Key));
  const inMore = MORE_LINKS.find((l) => isActive(path, l.href));
  const item = "flex h-10 items-center gap-2 rounded-xl px-3.5 text-[15px] font-semibold transition-colors [&_svg]:size-[18px]";
  return (
    <nav aria-label={t("ph.title")} className="mb-3 hidden min-w-0 items-center gap-1 rounded-2xl bg-card p-1 ring-1 ring-border lg:flex">
      {SECTIONS.filter((s) => MAIN_TABS.includes(s.key)).map((s) => {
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
            <DropdownMenuItem key={l.href} render={<Link href={l.href} />} className={cn("h-11 gap-3 rounded-lg px-2.5 text-[15px] font-medium", isActive(path, l.href) && "bg-accent font-semibold")}>
              <l.icon className="size-[18px]! text-muted-foreground" />
              {label(l.key)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

function SheetFrame({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode }) {
  const t = useT();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" showCloseButton={false} className="rounded-t-3xl border-0 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-foreground/15" />
        <SheetHeader className="flex-row items-center justify-between p-0">
          <SheetTitle className="text-lg font-semibold">{title}</SheetTitle>
          <Button variant="ghost" size="icon-sm" className="rounded-full bg-muted/70" aria-label={t("common.close")} onClick={() => onOpenChange(false)}>
            <X />
          </Button>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** A row in the More menu: icon, name, a few words, arrow. Big enough to tap easily. */
function MoreRow({ href, icon, tone, title, hint, onPick, dark }: { href: string; icon: ReactNode; tone: Tone; title: string; hint?: string; onPick: () => void; dark?: boolean }) {
  return (
    <Link href={href} onClick={onPick} className={cn("flex min-h-16 items-center gap-3 px-3.5 py-2.5 active:bg-muted", dark ? "rounded-2xl bg-forest text-white active:bg-forest/90" : "hover:bg-muted/60")}>
      {dark ? <span className="flex size-[42px] shrink-0 items-center justify-center rounded-[13px] bg-gold/20 text-gold [&_svg]:size-[22px]">{icon}</span> : <IconChip tone={tone} className="size-[42px] rounded-[13px] [&_svg]:size-[22px]">{icon}</IconChip>}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{title}</span>
        {hint && <span className={cn("block truncate text-sm", dark ? "text-white/70" : "text-muted-foreground")}>{hint}</span>}
      </span>
      <ChevronRight className={cn("size-5 shrink-0", dark ? "text-white/60" : "text-muted-foreground")} />
    </Link>
  );
}

function MoreGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="px-1 text-sm font-bold text-muted-foreground">{title}</h3>
      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-border">{children}</div>
    </section>
  );
}

/** Phones: Home · Udhar · ＋ · Household · More, always at the bottom. ＋ opens "add money in / out" straight away. */
export function BottomBar({ book, user }: { book: Book; user?: AccountUser }) {
  const t = useT();
  const path = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [entryType, setEntryType] = useState<ManualType | null>(null);
  const close = () => setMoreOpen(false);
  const tab = (href: string, label: string, Icon: typeof Wallet) => {
    const active = isActive(path, href);
    return (
      <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("group flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground", active && "text-primary")}>
        <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors", active ? "bg-secondary" : "group-active:bg-muted")}>
          <Icon className="size-6" />
        </span>
        <span className="max-w-full truncate px-0.5">{label}</span>
      </Link>
    );
  };
  const moreActive = !["/personal", "/personal/udhar", "/personal/household"].some((h) => isActive(path, h));
  return (
    <>
      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        <nav aria-label={t("ph.title")} className="mx-auto grid h-[72px] max-w-md grid-cols-5 items-end px-1 pb-1">
          {tab("/personal", t("ph.short.home"), Home)}
          {tab("/personal/udhar", t("ph.tabs.udhar"), UserRoundPlus)}
          <div className="flex h-full items-start justify-center">
            <button type="button" onClick={() => setEntryType("expense")} aria-label={t("ph.addEntry")} aria-haspopup="dialog" className="-mt-6 flex size-[60px] items-center justify-center rounded-[20px] bg-hero text-gold shadow-lg shadow-indigo-950/35 ring-4 ring-card [&_svg]:text-gold transition-transform active:scale-95">
              <Plus className="size-8" strokeWidth={2.5} />
            </button>
          </div>
          {tab("/personal/household", t("ph.tabs.household"), CalendarDays)}
          <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground", moreActive && "text-primary")}>
            <span className={cn("flex h-8 w-14 items-center justify-center rounded-full", moreActive && "bg-secondary")}>
              <Ellipsis className="size-6" />
            </span>
            {t("ph.short.more")}
          </button>
        </nav>
      </div>

      <SheetFrame open={moreOpen} onOpenChange={setMoreOpen} title={t("ph.short.more")}>
        <div className="-mx-1 flex max-h-[75dvh] flex-col gap-4 overflow-y-auto px-1 pb-1">
          {/* who is signed in → their account, language and lock */}
          {user && (
            <Link href="/account" onClick={close} className="flex min-h-16 items-center gap-3 rounded-2xl bg-muted/60 p-3 hover:bg-muted active:bg-muted">
              <UserAvatar name={user.name} className="size-11 text-sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold">{user.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{t("ph.more.account")}</span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" />
            </Link>
          )}
          <MoreGroup title={t("ph.more.money")}>
            <MoreRow href="/personal/entries" icon={<ListOrdered />} tone="emerald" title={t("ph.more.entries")} hint={t("ph.sections.entries")} onPick={close} />
            <MoreRow href="/personal/wallets" icon={<Wallet />} tone="sky" title={t("ph.more.wallets")} hint={t("ph.more.walletsHint")} onPick={close} />
            <MoreRow href="/personal/report" icon={<BarChart3 />} tone="violet" title={t("ph.tabs.report")} hint={t("ph.more.reportHint")} onPick={close} />
            <MoreRow href="/personal/passbook" icon={<BookText />} tone="slate" title={t("ph.passbook.title")} hint={t("ph.passbook.sheetHint")} onPick={close} />
            <MoreRow href="/personal/year" icon={<CalendarRange />} tone="indigo" title={t("ph.tabs.year")} hint={t("ph.more.yearHint")} onPick={close} />
          </MoreGroup>
          <MoreGroup title={t("ph.more.plan")}>
            <MoreRow href="/personal/budgets" icon={<Target />} tone="rose" title={t("ph.tabs.budgets")} hint={t("ph.more.budgetsHint")} onPick={close} />
            <MoreRow href="/personal/goals" icon={<PiggyBank />} tone="violet" title={t("ph.tabs.goals")} hint={t("ph.more.goalsHint")} onPick={close} />
            <MoreRow href="/personal/occasions" icon={<Sparkles />} tone="amber" title={t("ph.tabs.occasions")} hint={t("ph.more.occasionsHint")} onPick={close} />
            <MoreRow href="/personal/reminders" icon={<BellRing />} tone="orange" title={t("ph.tabs.reminders")} hint={t("ph.sections.reminders")} onPick={close} />
            <MoreRow href="/personal/tools" icon={<Calculator />} tone="sky" title={t("ph.tabs.tools")} hint={t("ph.more.toolsHint")} onPick={close} />
          </MoreGroup>
          <MoreGroup title={t("ph.more.setup")}>
            <MoreRow href="/personal/categories" icon={<Tags />} tone="slate" title={t("ph.tabs.categories")} onPick={close} />
            <MoreRow href="/personal/books" icon={<BookOpen />} tone="slate" title={t("ph.books.title")} hint={t("ph.more.booksHint")} onPick={close} />
            <MoreRow href="/account" icon={<Settings />} tone="slate" title={t("ph.more.settings")} hint={t("ph.more.settingsHint")} onPick={close} />
          </MoreGroup>
          <MoreRow href="/my-mandals" icon={<Building2 />} tone="violet" title={t("ph.myMandals.title")} hint={t("ph.more.mandalsHint")} onPick={close} dark />
          <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-border">
            <MoreRow href="/onboarding" icon={<Layers />} tone="slate" title={t("ph.backToMandals")} onPick={close} />
            <SignOutRow />
          </div>
        </div>
      </SheetFrame>

      <NewEntryDialog book={book} type={entryType} onClose={() => setEntryType(null)} />
    </>
  );
}

function SignOutRow() {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} data-track="logout" onClick={() => start(() => logoutAction())} className="flex min-h-16 w-full items-center gap-3 px-3.5 py-2.5 text-left text-destructive hover:bg-destructive/5 active:bg-destructive/10 disabled:opacity-60">
      <IconChip tone="rose" className="size-[42px] rounded-[13px] [&_svg]:size-[22px]">{pending ? <Loader2 className="animate-spin" /> : <LogOut />}</IconChip>
      <span className="min-w-0 flex-1 text-base font-bold">{pending ? t("shell.signingOut") : t("shell.signOut")}</span>
    </button>
  );
}

/** Around every Personal Hisab page: tabs (desktop) or the bottom bar (phones), and the privacy note. */
export function PersonalShell({ switcher, bottomBar, children }: { switcher?: ReactNode; bottomBar: ReactNode; children: ReactNode }) {
  const t = useT();
  return (
    <div className="pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="lg:flex lg:flex-wrap lg:items-center lg:gap-3">
        {switcher}
        <TopTabs />
      </div>
      <p className="no-print mb-4 flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <Lock className="size-3.5 shrink-0" /> {t("ph.private")}
      </p>
      {children}
      {bottomBar}
    </div>
  );
}

/** Big tappable tiles for every section (on the overview). */
export function SectionTiles({ stats }: { stats: Partial<Record<string, ReactNode>> }) {
  const t = useT();
  return (
    <nav aria-label={t("ph.sectionsTitle")} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {SECTIONS.filter((s) => s.key !== "overview").map((s) => (
        <Link key={s.href} href={s.href} className="flex flex-col gap-2 rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06] transition-[background-color,transform] hover:bg-muted/50 active:scale-[0.98]">
          <span className="flex items-center justify-between">
            <IconChip tone={s.tone} size="sm">
              <s.icon />
            </IconChip>
            <ChevronRight className="size-4 text-muted-foreground" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold">{t(`ph.tabs.${s.key}` as Key)}</span>
            <span className="block truncate text-xs text-muted-foreground">{stats[s.key] ?? t(`ph.sections.${s.key}` as Key)}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
