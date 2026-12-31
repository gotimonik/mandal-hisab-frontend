"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

const GUEST_COOKIE = "mh_guest";

/** Let this browser into Personal Hisab without an account (src/proxy.ts), then open it. */
export function startAsGuest(router: ReturnType<typeof useRouter>) {
  document.cookie = `${GUEST_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  router.push("/personal");
}

/**
 * A real link, so a tap works even before the page's code has loaded (slow connection): then
 * src/proxy.ts gives the pass and opens Personal Hisab. After that it opens without a page load.
 */
function useGuestLink() {
  const router = useRouter();
  return {
    href: "/personal?guest=1",
    onClick: (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      startAsGuest(router);
    },
  };
}

/**
 * "Start without an account": Personal Hisab kept on this phone. When the person later signs in or
 * creates an account, everything noted here moves into it (features/personal/offline/store claimGuest).
 */
export function GuestStartButton({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <a {...useGuestLink()} className={className}>
      {children}
    </a>
  );
}

/** Whether this device has a hisab made without an account (so signing in should end in Personal Hisab). */
export function useGuestData(): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    let live = true;
    void import("./offline/store").then((m) => m.guestHasData()).then((v) => live && setHas(v));
    return () => {
      live = false;
    };
  }, []);
  return has;
}

/** Sign-in / sign-up pages (also inside the iOS and Android apps): try Personal Hisab first, no account needed. */
export function GuestStartCard({ className }: { className?: string }) {
  const t = useT();
  return (
    <a {...useGuestLink()} className={cn("flex w-full items-center gap-3 rounded-2xl bg-primary/5 p-3.5 text-left ring-1 ring-primary/25 transition-colors hover:bg-primary/10 active:bg-primary/15", className)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest text-gold">
        <Smartphone className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{t("phGuest.start")}</span>
        <span className="block text-xs text-muted-foreground">{t("phGuest.startSub")}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-primary" />
    </a>
  );
}
