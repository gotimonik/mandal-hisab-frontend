"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isTouchDevice } from "@/lib/touch";

const TYPES = /^(text|search|tel|email|password|number|url|)$/;
const opensKeyboard = (el: EventTarget | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TYPES.test(el.getAttribute("type") ?? "") && !el.readOnly);

/**
 * Small things that make the phone screens behave like an app's:
 * - a new screen eases in (from the right going deeper, from the left going back); `slide={false}`
 *   only fades, for layouts whose bottom bar is inside <main> (moving it would move the bar);
 * - the bottom bar steps aside while the keyboard is up (`kb-open` on <html>, see globals.css).
 */
export function PhoneFeel({ slide = true }: { slide?: boolean }) {
  const pathname = usePathname();
  const last = useRef(pathname);
  const popped = useRef(false);

  useEffect(() => {
    const onPop = () => (popped.current = true);
    const onFocus = (e: FocusEvent) => {
      if (isTouchDevice() && opensKeyboard(e.target)) document.documentElement.classList.add("kb-open");
    };
    const onBlur = () => document.documentElement.classList.remove("kb-open");
    window.addEventListener("popstate", onPop);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      onBlur();
    };
  }, []);

  useEffect(() => {
    const from = last.current;
    const back = popped.current;
    last.current = pathname;
    popped.current = false;
    if (from === pathname) return;
    if (!window.matchMedia?.("(max-width: 1023px) and (prefers-reduced-motion: no-preference)").matches) return;
    const depth = (p: string) => p.split("/").filter(Boolean).length;
    const x = !slide ? 0 : back ? -18 : depth(pathname) > depth(from) ? 18 : 0;
    document.querySelector("main")?.animate?.([{ opacity: 0.35, transform: x ? `translateX(${x}px)` : "none" }, { opacity: 1, transform: "none" }], { duration: 190, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
  }, [pathname, slide]);

  return null;
}
