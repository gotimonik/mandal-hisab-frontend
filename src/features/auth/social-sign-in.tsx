"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
// Types only: the plugin's web code is never bundled (the app talks to it by name, like the others).
import { oauthLoginAction, oauthNonceAction } from "@/app/actions/auth";
import { FormError } from "@/components/app/field";
import { Button } from "@/components/ui/button";
import { useLang, useT } from "@/i18n/client";
import { track } from "@/lib/analytics";
import type { SocialLoginPlugin } from "@capgo/capacitor-social-login";
import { Loader2 } from "lucide-react";

/**
 * "Continue with Google / Apple" on the sign-in and sign-up pages.
 *
 *   - Website: Google's own button (Google Identity Services) and Sign in with Apple JS (popup).
 *   - iPhone / Android app: the native sign-in sheets (@capgo/capacitor-social-login) — Google
 *     doesn't allow its sign-in page inside an app's web view. Apple is offered on the iPhone only.
 *
 * Either way we get the provider's ID token, carrying a nonce the API issued a moment before; the
 * API checks both and signs the person in (or creates their account). A button whose client ID
 * isn't configured, or an older app without the plugin, simply doesn't show.
 */

const GOOGLE_WEB = process.env.NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
const GOOGLE_IOS = process.env.NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "";
const APPLE_SERVICES = process.env.NEXT_PUBLIC_APPLE_SERVICES_ID ?? "";
/** the iPhone app's bundle ID: the audience of Apple's token there */
const APPLE_BUNDLE = "com.mandalhisab.app";
const GSI_SRC = "https://accounts.google.com/gsi/client";
const APPLE_SRC = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";
/** our nonces live 10 minutes: get a fresh one well before */
const NONCE_REFRESH = 8 * 60_000;

type Where = "web" | "ios" | "android";
type Provider = "google" | "apple";

interface GoogleId {
  initialize(o: { client_id: string; nonce: string; callback: (r: { credential?: string }) => void; ux_mode?: "popup"; auto_select?: boolean; itp_support?: boolean; use_fedcm_for_button?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
}
interface AppleIdAuth {
  init(o: { clientId: string; scope: string; redirectURI: string; usePopup: boolean; nonce: string }): void;
  signIn(): Promise<{ authorization: { id_token: string; code?: string }; user?: { name?: { firstName?: string; lastName?: string } } }>;
}
type W = Window & { google?: { accounts: { id: GoogleId } }; AppleID?: { auth: AppleIdAuth } };

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string) {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scripts.delete(src);
        reject(new Error(`Couldn't load ${src}`));
      };
      document.head.appendChild(s);
    });
    scripts.set(src, p);
  }
  return p;
}

let social: SocialLoginPlugin | undefined;
let socialReady: Promise<void> | undefined;
/** The native plugin (talked to by name). */
function nativePlugin(): SocialLoginPlugin {
  social ??= registerPlugin<SocialLoginPlugin>("SocialLogin");
  return social;
}
/**
 * Set the plugin up once. Never resolve a Promise *with* the plugin: Capacitor plugin objects look
 * "thenable", so awaiting one calls a native method named "then" that doesn't exist and hangs.
 */
function nativeReady(where: Exclude<Where, "web">): Promise<void> {
  socialReady ??= nativePlugin()
    .initialize(
      where === "ios"
        ? { google: GOOGLE_IOS ? { iOSClientId: GOOGLE_IOS, iOSServerClientId: GOOGLE_WEB, mode: "online" } : undefined, apple: { clientId: APPLE_BUNDLE } }
        : // Android: only Google's ID token is needed. Without this the plugin runs a second
          // "authorization" step after sign-in (a second account picker) that a standard Capacitor
          // app can't finish, so sign-in failed.
          { google: { webClientId: GOOGLE_WEB, mode: "online", skipAuthOnlyAuthorizationAfterSignIn: true } },
    )
    .catch((e) => {
      socialReady = undefined;
      throw e;
    });
  return socialReady;
}

/** Where the page runs: the website, or inside the iPhone / Android app (with the sign-in plugin). */
function detectWhere(): Where | null {
  const p = Capacitor.getPlatform();
  if (p === "web") return "web";
  if ((p === "ios" || p === "android") && Capacitor.isPluginAvailable("SocialLogin")) return p;
  return null;
}
const noSubscribe = () => () => {};

/**
 * Sign in with Apple on the website: the return URL is the page the person is on. Apple's popup
 * hands its answer back to the page that opened it only when that page is the return URL —
 * otherwise it sends the popup itself there. Both pages are return URLs of the Services ID.
 */
const appleReturnPath = () => (typeof window !== "undefined" && window.location.pathname === "/register" ? "/register" : "/login");

/**
 * Apple sends the person's name only the first time they use Sign in with Apple here. If that
 * first time was on the sign-in page (no account yet), keep the name for the sign-up page.
 */
const APPLE_NAME_KEY = "mh.appleName";
const keepAppleName = (name: string) => {
  try {
    sessionStorage.setItem(APPLE_NAME_KEY, name);
  } catch {
    /* private mode */
  }
};
const keptAppleName = () => {
  try {
    return sessionStorage.getItem(APPLE_NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

/** The person closed the sheet / popup: nothing to report. */
const cancelled = (e: unknown) => {
  const m = String((e as { error?: string; message?: string })?.error ?? (e as Error)?.message ?? e).toLowerCase();
  return m.includes("cancel") || m.includes("closed") || m.includes("1001");
};

/** Whether a Google / Apple button shows here (sign-up keeps its email form open when none does). */
export function useSocialAvailable() {
  const where = useSyncExternalStore(noSubscribe, detectWhere, () => null);
  if (where === "web") return !!GOOGLE_WEB || !!APPLE_SERVICES;
  if (where === "ios") return true;
  if (where === "android") return !!GOOGLE_WEB;
  return false;
}

export function SocialSignIn({ next, signUp = false }: { next: string | null; signUp?: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  // decided in the browser (the app and the website get the same page); nothing on the server
  const where = useSyncExternalStore(noSubscribe, detectWhere, () => null);
  const [nonce, setNonce] = useState<string | null>(null);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  // signing in with Google / Apple without an account: point to Create account
  const [noAccount, setNoAccount] = useState(false);
  const googleBox = useRef<HTMLDivElement>(null);

  // Next keeps a page it leaves alive but hidden (cacheComponents): when the person signs in and
  // later comes back here (e.g. after signing out), don't show the old spinner or error.
  useEffect(
    () => () => {
      setBusy(null);
      setError(null);
      setNoAccount(false);
    },
    [],
  );

  const showGoogle = where === "web" ? !!GOOGLE_WEB : where === "ios" ? !!GOOGLE_IOS && !!GOOGLE_WEB : where === "android" ? !!GOOGLE_WEB : false;
  const showApple = where === "web" ? !!APPLE_SERVICES : where === "ios";
  const any = showGoogle || showApple;

  const refreshNonce = useCallback(async () => {
    const r = await oauthNonceAction();
    if (r.ok) setNonce(r.data.nonce);
    return r.ok ? r.data.nonce : null;
  }, []);

  // a nonce ready before the tap (a popup must open straight from the tap), renewed in time
  useEffect(() => {
    if (!any) return;
    let alive = true;
    const load = () =>
      void oauthNonceAction().then((r) => {
        if (alive && r.ok) setNonce(r.data.nonce);
      });
    load();
    const id = setInterval(load, NONCE_REFRESH);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [any]);

  const finish = useCallback(
    async (provider: Provider, idToken: string, usedNonce: string, name?: string, code?: string) => {
      const fullName = name || (provider === "apple" ? keptAppleName() : "");
      const r = await oauthLoginAction({
        provider,
        idToken,
        nonce: usedNonce,
        name: fullName || undefined,
        code: code || undefined,
        web: where === "web" ? appleReturnPath() : undefined,
        // the sign-in page only signs in; the sign-up page may create the account
        intent: signUp ? "signup" : "signin",
      });
      if (!r.ok) {
        setBusy(null);
        setError(r.error);
        setNoAccount(r.code === "NO_ACCOUNT");
        if (r.code === "NO_ACCOUNT" && provider === "apple" && fullName) keepAppleName(fullName);
        void refreshNonce();
        return;
      }
      track(signUp ? "sign_up" : "login", { method: provider });
      router.replace(next ?? "/onboarding?auto=1");
      router.refresh();
    },
    [next, refreshNonce, router, signUp, where],
  );

  // website: Google draws its own button (its branding rules), with our nonce
  useEffect(() => {
    if (where !== "web" || !showGoogle || !nonce || !googleBox.current) return;
    const box = googleBox.current;
    let gone = false;
    loadScript(GSI_SRC)
      .then(() => {
        const g = (window as W).google?.accounts.id;
        if (gone || !g) return;
        g.initialize({
          client_id: GOOGLE_WEB,
          nonce,
          ux_mode: "popup",
          auto_select: false,
          itp_support: true,
          use_fedcm_for_button: true,
          callback: (res) => {
            if (!res.credential) return;
            setError(null);
            setNoAccount(false);
            setBusy("google");
            void finish("google", res.credential, nonce);
          },
        });
        box.replaceChildren();
        g.renderButton(box, { type: "standard", theme: "outline", size: "large", shape: "pill", text: signUp ? "signup_with" : "continue_with", logo_alignment: "center", width: Math.min(400, Math.max(200, box.offsetWidth)), locale: lang });
      })
      .catch(() => setError(t("auth.socialFailed")));
    return () => {
      gone = true;
    };
  }, [where, showGoogle, nonce, finish, lang, signUp, t]);

  // website: Apple's script ready before the tap
  useEffect(() => {
    if (where === "web" && showApple) void loadScript(APPLE_SRC).catch(() => {});
  }, [where, showApple]);

  async function apple() {
    setError(null);
    setNoAccount(false);
    const n = nonce ?? (await refreshNonce());
    if (!n) return setError(t("auth.socialFailed"));
    setBusy("apple");
    try {
      if (where === "web") {
        await loadScript(APPLE_SRC);
        const a = (window as W).AppleID!.auth;
        a.init({ clientId: APPLE_SERVICES, scope: "name email", redirectURI: `${window.location.origin}${appleReturnPath()}`, usePopup: true, nonce: n });
        const res = await a.signIn();
        const nm = res.user?.name;
        await finish("apple", res.authorization.id_token, n, [nm?.firstName, nm?.lastName].filter(Boolean).join(" "), res.authorization.code);
      } else {
        await nativeReady(where as Exclude<Where, "web">);
        // no scopes: the plugin then asks Apple for full name + email itself (iOS names them
        // "full_name" / "email" — passing "name" made Apple leave the email out of the token)
        const res = await nativePlugin().login({ provider: "apple", options: { nonce: n } });
        // Apple's one-time code (the plugin returns it as the "access token" by default): the API keeps
        // a refresh token from it, so deleting the account can revoke the Apple sign-in
        const r = res.result as { idToken: string | null; authorizationCode?: string; accessToken?: { token?: string } | null; profile?: { givenName: string | null; familyName: string | null } };
        if (!r.idToken) throw new Error("No ID token");
        await finish("apple", r.idToken, n, [r.profile?.givenName, r.profile?.familyName].filter(Boolean).join(" "), r.authorizationCode ?? r.accessToken?.token);
      }
    } catch (e) {
      setBusy(null);
      if (!cancelled(e)) setError(t("auth.socialFailed"));
    }
  }

  async function googleNative() {
    setError(null);
    setNoAccount(false);
    const n = nonce ?? (await refreshNonce());
    if (!n) return setError(t("auth.socialFailed"));
    setBusy("google");
    try {
      await nativeReady(where as Exclude<Where, "web">);
      const res = await nativePlugin().login({ provider: "google", options: { nonce: n } });
      const r = res.result as { idToken?: string | null };
      if (!r.idToken) throw new Error("No ID token");
      await finish("google", r.idToken, n);
    } catch (e) {
      setBusy(null);
      if (!cancelled(e)) setError(t("auth.socialFailed"));
    }
  }

  if (!any) return null;
  return (
    <div className="flex flex-col gap-2.5">
      <FormError message={error} />
      {noAccount && (
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} replace className="-mt-1 text-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          {t("auth.createAccount")} →
        </Link>
      )}
      {showApple && (
        <Button type="button" size="lg" disabled={!!busy} onClick={apple} className="bg-black text-white hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/85">
          {busy === "apple" ? <Loader2 className="animate-spin" /> : <AppleLogo />} {t("auth.continueApple")}
        </Button>
      )}
      {showGoogle &&
        (where === "web" ? (
          <div className="relative flex min-h-11 justify-center">
            <div ref={googleBox} className="flex w-full justify-center" aria-label={t("auth.continueGoogle")} />
            {busy === "google" && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70">
                <Loader2 className="size-5 animate-spin" />
              </span>
            )}
          </div>
        ) : (
          <Button type="button" size="lg" variant="outline" disabled={!!busy} onClick={googleNative} className="border-[#747775] bg-white text-[#1f1f1f] hover:bg-zinc-50 hover:text-[#1f1f1f] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#1f1f20] dark:hover:text-[#e3e3e3]">
            {busy === "google" ? <Loader2 className="animate-spin" /> : <GoogleLogo />} {t("auth.continueGoogle")}
          </Button>
        ))}
      <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground" role="separator">
        <span className="h-px flex-1 bg-border" /> {t("auth.orEmail")} <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}

/** Google's "G" (for the app's own button; the website uses Google's button). */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Apple's logo, as Apple's sign-in button guidelines ask. */
function AppleLogo() {
  return (
    <svg viewBox="0 0 814 1000" className="size-4" aria-hidden fill="currentColor">
      <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
    </svg>
  );
}
