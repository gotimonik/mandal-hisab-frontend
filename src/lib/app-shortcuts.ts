import type { T } from "@/i18n/core";

/**
 * The phone's own shortcuts: press and hold the app's icon for "Collect hapta", "Add spending" …
 * (iOS and Android). Set from here, so they are in the app's language and fit the person: an
 * admin's Mandal, a member's own payments, and Personal Hisab for everyone.
 */
export interface AppShortcut {
  id: "collect" | "paid" | "upad" | "spend" | "shot";
  label: string;
  /** where it opens; `via` tells it apart from a link (the same shortcut can be used again and again) */
  path: string;
}

export interface ShortcutOrg {
  id: string;
  /** may record what members pay */
  collects: boolean;
}

const VIA = "via=shortcut";
const at = (path: string) => `${path}${path.includes("?") ? "&" : "?"}${VIA}`;

/** At most four: phones show no more. The first is nearest to the finger. */
export function shortcutsFor(t: T, org: ShortcutOrg | null): AppShortcut[] {
  const base = org ? `/org/${org.id}` : "";
  return [
    ...(org?.collects ? [{ id: "collect" as const, label: t("sc.collect"), path: at(`${base}/collect`) }, { id: "upad" as const, label: t("sc.upad"), path: at(`${base}/fund-loans`) }] : []),
    ...(org && !org.collects ? [{ id: "paid" as const, label: t("sc.paid"), path: at(`${base}/my?pay=1`) }, { id: "upad" as const, label: t("sc.myUpad"), path: at(`${base}/my/upad`) }] : []),
    { id: "spend", label: t("sc.spend"), path: at("/personal?add=expense") },
    { id: "shot", label: t("sc.shot"), path: at("/personal/shared") },
  ];
}

/** The page behind a shortcut that opened the app; null when it was an ordinary link. */
export function shortcutPath(target: string): string | null {
  const u = new URL(target, "https://x");
  if (u.searchParams.get("via") !== "shortcut") return null;
  u.searchParams.delete("via");
  return u.pathname + u.search + u.hash;
}
