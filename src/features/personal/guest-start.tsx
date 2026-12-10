"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

const GUEST_COOKIE = "mh_guest";

/** Let this browser into Personal Hisab without an account (src/proxy.ts), then open it. */
export function startAsGuest(router: ReturnType<typeof useRouter>) {
  document.cookie = `${GUEST_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  router.push("/personal");
}

/**
 * "Start without an account": Personal Hisab kept on this phone. When the person later signs in or
 * creates an account, everything noted here moves into it (features/personal/offline/store claimGuest).
 */
export function GuestStartButton({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <button type="button" onClick={() => startAsGuest(router)} className={className}>
      {children}
    </button>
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
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => startAsGuest(router)}
      className={cn("flex w-full items-center gap-3 rounded-2xl bg-card p-3.5 text-left shadow-card ring-1 ring-foreground/[0.06] transition-colors hover:bg-muted/60", className)}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest text-gold">
        <Smartphone className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{t("phGuest.start")}</span>
        <span className="block text-xs text-muted-foreground">{t("phGuest.startSub")}</span>
      </span>
    </button>
  );
}
