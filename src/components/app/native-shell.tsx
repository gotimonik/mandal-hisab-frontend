"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { shortcutPath } from "@/lib/app-shortcuts";
import { onSharedImage } from "@/lib/native-plugins";
import { SHARED_PAGE, putSharedImage } from "@/lib/shared-image";
import { APP_START, appLinkTarget, isWebOnlyPath } from "@/lib/native";

/**
 * Only does something inside the iOS / Android app (Capacitor); on the website it renders nothing.
 * - Hides the launch splash once the page has loaded.
 * - Stops links to website-only pages (e.g. the logo) from opening them in the app.
 * - Android back button: closes an open dialog/sheet first, then goes back, and leaves the app on the first screen.
 * - Status bar text follows light / dark mode.
 * - Adds `native-app` / `native-ios` / `native-android` classes to <html> for app-only styling.
 * - A tapped mandalhisab.com link that opened the app (Universal / App Links) opens that screen.
 * - A picture shared to the app from another one (Android: "Share → MandalHisab") opens its page.
 * - Keeps Personal Hisab ready for opening without internet and without an account (public/sw.js).
 */
const GUEST_WARMED = "mh-guest-warmed-3";
const GUEST_SCREENS = ["/personal", "/personal/entries", "/personal/report", "/personal/wallets", "/personal/categories", "/personal/budgets", "/personal/goals", "/personal/occasions", "/personal/loans", "/personal/reminders", "/personal/household", "/personal/udhar", "/personal/year", "/personal/week", "/personal/spend", "/personal/family", "/personal/tools", "/personal/passbook", "/personal/books", "/personal/shared", `/personal/wallets/${"0".repeat(24)}`, `/personal/categories/${"0".repeat(24)}`];

/** In the app, online: keep every Personal Hisab screen as drawn without an account (at most every 12 hours). */
function keepGuestScreens() {
  if (!("serviceWorker" in navigator) || navigator.onLine === false) return;
  try {
    if (Date.now() - (Number(localStorage.getItem(GUEST_WARMED)) || 0) < 12 * 3_600_000) return;
  } catch {
    /* private mode: just do it */
  }
  void navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      reg.active?.postMessage({ type: "warm-guest", urls: GUEST_SCREENS });
      try {
        localStorage.setItem(GUEST_WARMED, String(Date.now()));
      } catch {
        /* nothing to remember it in */
      }
    })
    .catch(() => {});
}
const LAST_LINK = "mh.lastAppLink";
export function NativeShell() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const html = document.documentElement;
    html.classList.add("native-app", `native-${Capacitor.getPlatform()}`);
    // opened offline later, with no account: Personal Hisab still opens
    const warmLater = window.setTimeout(keepGuestScreens, 4000);
    const cleanupsFirst = () => window.clearTimeout(warmLater);
    const cleanups: (() => void)[] = [cleanupsFirst];

    // Website-only pages (home, features, download, about, FAQ) never open in the app.
    // Links to them — like the logo (href="/") — do nothing on sign-in pages and go to the Mandal elsewhere.
    const AUTH = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !isWebOnlyPath(url.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!AUTH.includes(window.location.pathname)) window.location.assign(APP_START);
    };
    document.addEventListener("click", onClick, { capture: true });
    cleanups.push(() => document.removeEventListener("click", onClick, { capture: true }));

    (async () => {
      // The page has loaded: take down the launch splash (app icon on purple).
      const { SplashScreen } = await import("@capacitor/splash-screen");
      void SplashScreen.hide({ fadeOutDuration: 300 }).catch(() => {});

      const { App } = await import("@capacitor/app");
      // A mandalhisab.com link opened the app: show that screen. (The event is kept until the page
      // listens, so a link that launched the app is caught too; each link is opened once.)
      const opened = await App.addListener("appUrlOpen", ({ url }) => {
        const target = appLinkTarget(url);
        if (!target) return;
        // a shortcut on the app's icon: every tap counts, even when its page is already open
        const page = shortcutPath(target);
        if (page) return window.location.assign(page);
        if (sessionStorage.getItem(LAST_LINK) === url) return;
        sessionStorage.setItem(LAST_LINK, url);
        if (target !== window.location.pathname + window.location.search) window.location.assign(target);
      });
      cleanups.push(() => void opened.remove());

// a payment screenshot shared from Google Pay, PhonePe …
      cleanups.push(
        await onSharedImage(async (blob) => {
          await putSharedImage(blob);
          window.location.assign(SHARED_PAGE);
        }),
      );

      const back = await App.addListener("backButton", ({ canGoBack }) => {
        const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
        if (dialog) {
          (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
          return;
        }
        if (canGoBack) window.history.back();
        else void App.exitApp();
      });
      cleanups.push(() => void back.remove());

      const { StatusBar, Style } = await import("@capacitor/status-bar");
      const sync = () => void StatusBar.setStyle({ style: html.classList.contains("dark") ? Style.Dark : Style.Light }).catch(() => {});
      sync();
      const obs = new MutationObserver(sync);
      obs.observe(html, { attributes: true, attributeFilter: ["class"] });
      cleanups.push(() => obs.disconnect());
    })();

    return () => cleanups.forEach((f) => f());
  }, []);
  return null;
}
