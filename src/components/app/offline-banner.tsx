"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Shown while the phone or computer has no internet: what's on screen may be out of date and saving won't work (except in Personal Hisab, which saves on the device). */
export function OfflineBanner() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  // Personal Hisab keeps working offline (it saves on this device and sends later); a Mandal's hisab doesn't
  const personal = usePathname()?.startsWith("/personal") ?? false;

  // Offline, a tap on a link would fail and fall back to a full page load — which shows the
  // browser's (or the app's) offline page and loses the screen. Stay on this page instead.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navigator.onLine || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Personal Hisab works offline: its pages are kept on this device (public/sw.js) — open it the plain way
      if (/^\/personal(\/|$)/.test(url.pathname) && navigator.serviceWorker?.controller) {
        e.preventDefault();
        e.stopPropagation();
        window.location.assign(url.href);
        return;
      }
      // a link to a spot on this same page still works
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
      e.preventDefault();
      e.stopPropagation();
      toast.warning("You're offline · તમે ઑફલાઇન છો · आप ऑफ़लाइन हैं", { id: "offline-tap", description: "This opens once you're back online." });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  if (!offline) return null;
  // Personal Hisab without an account: nothing is sent anyway (document.cookie is read on the device only)
  const guest = personal && typeof document !== "undefined" && document.cookie.includes("mh_guest=");
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[150] flex items-center justify-center gap-2 bg-amber-500 px-4 pt-[calc(env(safe-area-inset-top)+0.4rem)] pb-1.5 text-center text-xs font-semibold text-amber-950 shadow">
      <WifiOff className="size-3.5 shrink-0" />
      <span>{personal && guest ? "No internet · ઇન્ટરનેટ નથી · इंटरनेट नहीं — Personal Hisab works as usual, on this phone." : personal ? "No internet · ઇન્ટરનેટ નથી · इंटरनेट नहीं — Personal Hisab still saves on this phone and sends when you’re back online." : "No internet · ઇન્ટરનેટ નથી · इंटरनेट नहीं — changes can’t be saved until you’re back online."}</span>
    </div>
  );
}
