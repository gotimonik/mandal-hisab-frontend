"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { parentPath } from "@/lib/back";
import { startNavigationProgress } from "@/components/app/navigation-progress";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { isNativeApp, nativePlatform } from "@/lib/native-plugins";

/*
 * How many screens deep we are in this session, so "back" can step back through real history and
 * only falls back to the parent screen when there's nothing to go back to (e.g. opened from a
 * notification). Module-level: it survives moving between the Mandal and Personal Hisab layouts.
 */
let depth = 0;
let lastPath: string | null = null;
let popped = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (popped = true));

function useTrackDepth(pathname: string) {
  useEffect(() => {
    if (lastPath !== null && lastPath !== pathname) depth = popped ? Math.max(0, depth - 1) : depth + 1;
    popped = false;
    lastPath = pathname;
  }, [pathname]);
}

/** How far from the left edge the swipe may start, and how far it must go (px). */
const EDGE = 28;
const FAR = 64;

/** iPhone app: swipe right from the left edge to go back, as in every iPhone app. (Android has its own back gesture.) */
function useSwipeBack(enabled: boolean, goBack: () => void) {
  const latest = useRef(goBack);
  useEffect(() => {
    latest.current = goBack;
  });
  useEffect(() => {
    if (!enabled || !isNativeApp() || nativePlatform() !== "ios") return;
    const popupOpen = () => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]')].some((el) => el.getBoundingClientRect().width > 0);
    let from: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const p = e.touches[0];
      from = e.touches.length === 1 && p.clientX <= EDGE && !popupOpen() ? { x: p.clientX, y: p.clientY } : null;
    };
    const onEnd = (e: TouchEvent) => {
      const p = e.changedTouches[0];
      if (from && p && p.clientX - from.x > FAR && p.clientX - from.x > Math.abs(p.clientY - from.y) * 1.5) latest.current();
      from = null;
    };
    const onCancel = () => (from = null);
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onCancel);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [enabled]);
}

/**
 * "‹ Back" for every screen below the top level — the iOS app has no system back button.
 * `swipe`: the phone bar's button, which also answers the iPhone edge swipe.
 * `hide`: top-level screens (e.g. the bottom-bar tabs) where back makes no sense.
 */
export function BackButton({ hide = [], className, label = false, swipe = false }: { hide?: string[]; className?: string; label?: boolean; swipe?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useT();
  useTrackDepth(pathname);
  const parent = parentPath(pathname);
  const shown = !!parent && !hide.includes(pathname);
  const goBack = () => {
    startNavigationProgress();
    if (depth > 0) router.back();
    else if (parent) router.push(parent);
  };
  useSwipeBack(swipe && shown, goBack);
  if (!shown) return null;

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label={t("common.back")}
      className={cn("no-print flex shrink-0 items-center gap-0.5 rounded-full py-2 pr-2.5 pl-1.5 text-sm font-medium text-primary hover:bg-muted active:bg-muted", className)}
    >
      <ChevronLeft className="size-5" />
      {label && t("common.back")}
    </button>
  );
}
