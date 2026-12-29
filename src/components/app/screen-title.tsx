"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

/**
 * The name of the screen, shown in the phone's top bar like any app. <PageHeader> says what it is;
 * the bar (rendered by the layout, outside the page) reads it. Kept with its path, so the last
 * screen's name never shows over the next one while that is still loading.
 */
export interface Screen {
  path: string;
  title: string;
  /** what the screen is for: behind the bar's ⓘ on phones, so it doesn't push the work down */
  help?: string;
}
let current: Screen | null = null;
const listeners = new Set<() => void>();
const set = (s: Screen | null) => {
  current = s;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function ScreenTitle({ title, help }: { title: string; help?: string }) {
  const path = usePathname();
  useEffect(() => {
    const mine: Screen = { path, title, help };
    set(mine);
    return () => {
      if (current === mine) set(null);
    };
  }, [path, title, help]);
  return null;
}

/** The screen now on show, or null until its page has said. */
export function useScreen(): Screen | null {
  const path = usePathname();
  const s = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  return s?.path === path ? s : null;
}
