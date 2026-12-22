"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { onDataChanged } from "@/lib/data-changed";

/** away at least this long: what's on the screen may be old */
const AWAY_MS = 20_000;

/**
 * Keeps a Mandal's open page up to date with money recorded elsewhere: straight away when another
 * tab saves something, and when the person comes back to the app or this tab after being away (a
 * second admin may have collected meanwhile). `everyMs` also looks again while the page is open —
 * for Collection day, where several people collect at once. What is being typed stays.
 */
export function LiveRefresh({ everyMs }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let stale = false;
    let hiddenAt = 0;
    const visible = () => document.visibilityState === "visible";
    const refresh = () => {
      if (navigator.onLine === false) return;
      stale = false;
      router.refresh();
    };
    const off = everyMs
      ? () => {}
      : onDataChanged(() => {
          if (visible()) refresh();
          else stale = true;
        });
    const onVisible = () => {
      if (!visible()) {
        hiddenAt = Date.now();
        return;
      }
      if (stale || (hiddenAt && Date.now() - hiddenAt >= AWAY_MS)) refresh();
    };
    // a page the browser kept as it was (back / forward)
    const onShow = (e: PageTransitionEvent) => e.persisted && refresh();
    if (!everyMs) {
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("pageshow", onShow);
    }
    const timer = everyMs ? window.setInterval(() => visible() && refresh(), everyMs) : 0;
    return () => {
      off();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onShow);
      if (timer) window.clearInterval(timer);
    };
  }, [router, everyMs]);
  return null;
}
