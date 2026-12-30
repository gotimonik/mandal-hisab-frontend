"use client";

import { useEffect } from "react";
import { useLang, useT } from "@/i18n/client";
import { shortcutsFor, type ShortcutOrg } from "@/lib/app-shortcuts";
import { setAppShortcuts } from "@/lib/native-plugins";

const ORG = "mh:sc-org";
const SET = "mh:sc-set";

/**
 * Keeps the shortcuts on the app's icon right for this person (the app only; draws nothing).
 * In a Mandal it knows which one; elsewhere (`org` left out) the last Mandal's stay.
 */
export function AppShortcuts({ org }: { org?: ShortcutOrg }) {
  const t = useT();
  const lang = useLang();
  const id = org?.id;
  const collects = !!org?.collects;
  useEffect(() => {
    try {
      if (id) localStorage.setItem(ORG, JSON.stringify({ id, collects }));
      const last = JSON.parse(localStorage.getItem(ORG) ?? "null") as ShortcutOrg | null;
      const items = shortcutsFor(t, last);
      // phones allow only a few changes: send them only when something changed
      const now = JSON.stringify(items);
      if (localStorage.getItem(SET) === now) return;
      void setAppShortcuts(items).then((done) => done && localStorage.setItem(SET, now));
    } catch {
      /* no storage: the icon keeps what it had */
    }
  }, [id, collects, lang, t]);
  return null;
}
