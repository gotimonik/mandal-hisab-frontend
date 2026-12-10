"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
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

/** Is this page of the app kept on this device (public/sw.js keeps each page as last seen)? */
async function keptOffline(url: URL): Promise<boolean> {
  if (!navigator.serviceWorker?.controller || typeof caches === "undefined" || !/^\/(org|onboarding|my-mandals|all-members|account)(\/|$)/.test(url.pathname)) return false;
  try {
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const cache = await caches.open("mh-personal-pages-v1");
    return !!((await cache.match(new URL(path + url.search, url.origin).href, { ignoreVary: true })) ?? (await cache.match(new URL(path, url.origin).href, { ignoreVary: true })));
  } catch {
    return false;
  }
}

/** Shown while the phone or computer has no internet: what's on screen may be out of date and saving won't work (except in Personal Hisab, which saves on the device). */
export function OfflineBanner() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  // Personal Hisab keeps working offline (it saves on this device and sends later); a Mandal's hisab doesn't
  const personal = usePathname()?.startsWith("/personal") ?? false;

  // The signed-in app's pages are kept on this device as last seen, for showing offline (public/sw.js)
  const path = usePathname() ?? "";
  const appPage = /^\/(org|onboarding|my-mandals|all-members|account|personal)(\/|$)/.test(path);
  useEffect(() => {
    if (appPage && "serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, [appPage]);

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
      // a page of the app opened here before: kept on this device (public/sw.js), shown as it was
      void keptOffline(url).then((kept) => {
        if (kept) window.location.assign(url.href);
        else toast.warning("You're offline · તમે ઑફલાઇન છો · आप ऑफ़लाइन हैं", { id: "offline-tap", description: "This page wasn't opened on this phone with internet yet. It opens once you're back online." });
      });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  // the strip takes room at the top instead of covering the page: its height moves the page and the
  // sticky top bars down (globals.css, html.mh-offline); sheets and dialogs open above it
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const html = document.documentElement;
    const el = bar.current;
    if (!offline || !el) return;
    const fit = () => html.style.setProperty("--offline-bar", `${el.offsetHeight}px`);
    fit();
    html.classList.add("mh-offline");
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      ro.disconnect();
      html.classList.remove("mh-offline");
      html.style.removeProperty("--offline-bar");
    };
  }, [offline]);

  if (!offline) return null;
  // Personal Hisab without an account: nothing is sent anyway (document.cookie is read on the device only)
  const guest = personal && typeof document !== "undefined" && document.cookie.includes("mh_guest=");
  return (
    <div ref={bar} role="status" className="fixed inset-x-0 top-0 z-40 flex items-center justify-center gap-2 bg-amber-500 px-4 pt-[calc(env(safe-area-inset-top)+0.4rem)] pb-1.5 text-center text-xs font-semibold text-amber-950 shadow">
      <WifiOff className="size-3.5 shrink-0" />
      <span>{personal && guest ? "No internet · ઇન્ટરનેટ નથી · इंटरनेट नहीं — Personal Hisab works as usual, on this phone." : personal ? "No internet · ઇન્ટરનેટ નથી · इंटरनेट नहीं — Personal Hisab still saves on this phone and sends when you’re back online." : "No internet · ઇન્ટરનેટ નથી · इंटरनेट नहीं — showing what was last saved on this phone; changes can’t be saved until you’re back online."}</span>
    </div>
  );
}
