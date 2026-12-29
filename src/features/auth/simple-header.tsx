"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Building2, HandCoins, PiggyBank } from "lucide-react";

import { LanguageMenu } from "@/i18n/switcher";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { BackButton } from "@/components/app/back-button";
import { useScreen } from "@/components/app/screen-title";
import { parentPath } from "@/lib/back";

/** `account`: the signed-in person's menu (name, email, account & settings, sign out). */
export function SimpleHeader({ account }: { account?: ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const inPersonal = pathname.startsWith("/personal");
  // phones, on a screen below the first one: its name, like any app; otherwise the logo
  const screen = useScreen();
  const title = parentPath(pathname) ? screen?.title : undefined;
  return (
    <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b pt-[env(safe-area-inset-top)] border-border/60 bg-background/85 px-4 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 items-center gap-1">
      <BackButton swipe className="-ml-2" />
      {title && (
        <span aria-hidden className="truncate text-[17px] font-bold lg:hidden">
          {title}
        </span>
      )}
      <Link href="/onboarding" className={cn("flex items-center gap-2 font-bold tracking-tight", title && "max-lg:hidden")}>
        <span className="bg-hero flex size-8 items-center justify-center rounded-lg">
          <HandCoins className="size-4" />
        </span>
        MandalHisab
      </Link>
      </div>
      <div className="flex items-center gap-2">
        {/* Personal Hisab ⇄ the person's Mandals */}
        <Link href={inPersonal ? "/onboarding" : "/personal"} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={inPersonal ? t("ph.backToMandals") : t("ph.open")}>
          {inPersonal ? <Building2 className="size-4" /> : <PiggyBank className="size-4 text-emerald-600 dark:text-emerald-400" />}
          <span className="hidden sm:inline">{inPersonal ? t("ph.backToMandals") : t("ph.open")}</span>
        </Link>
        <LanguageMenu />
        {account}
      </div>
    </header>
  );
}
