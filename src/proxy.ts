import { NextResponse, type NextRequest } from "next/server";
import { APP_START, NATIVE_APP_UA, isWebOnlyPath } from "@/lib/native";

const PROTECTED = ["/org", "/onboarding", "/platform", "/account", "/invite", "/personal", "/my-mandals", "/all-members"];
/** Pages only for people who aren't signed in: someone signed in goes straight into the app. */
const SIGNED_OUT_ONLY = ["/login", "/register"];

/** A `next=` path from the query, only if it stays on this site. */
const safeNext = (v: string | null) => (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : null);

/**
 * 1. Inside the iOS / Android app, the website-only pages (home, features, guides, about,
 *    FAQ …) are skipped: the app goes straight to the user's Mandal, or to sign in.
 * 2. Optimistic auth check: visitors without a session cookie are sent to /login from
 *    protected areas. Real authentication and authorization happen in the API on every call.
 *    Personal Hisab is open without a session to someone who chose to use it without an account
 *    (the mh_guest cookie): then it lives on their device only.
 * 3. Someone already signed in who opens Sign in / Create account goes into the app instead
 *    (or to where `next=` points, e.g. an invitation). When the API said the session has
 *    expired (/login?expired=1), the stale cookie is removed here so the sign-in page shows.
 */
export function proxy(request: NextRequest) {
  const res = route(request);
  // signed in: the "without an account" pass isn't needed any more (its hisab moves into the account)
  if (request.cookies.has("mh_session") && request.cookies.has(GUEST_COOKIE)) res.cookies.delete(GUEST_COOKIE);
  return res;
}

/** Personal Hisab without an account (started from the home page or the sign-in page): kept on the device only. */
const GUEST_COOKIE = "mh_guest";
const isPersonal = (p: string) => p === "/personal" || p.startsWith("/personal/");

function route(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has("mh_session");

  if (isWebOnlyPath(pathname) && (request.headers.get("user-agent") ?? "").includes(NATIVE_APP_UA)) {
    // (using Personal Hisab without an account: the app opens there again)
    return NextResponse.redirect(new URL(hasSession ? APP_START : request.cookies.has(GUEST_COOKIE) ? "/personal" : "/login", request.url));
  }

  if (SIGNED_OUT_ONLY.includes(pathname)) {
    if (request.nextUrl.searchParams.has("expired")) {
      // the API refused this session: forget it, or every visit would bounce back into the app
      const res = NextResponse.next();
      res.cookies.delete("mh_session");
      res.cookies.delete("mh_org");
      return res;
    }
    if (hasSession) return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")) ?? APP_START, request.url));
    return NextResponse.next();
  }

  // "Use Personal Hisab without an account", tapped before the page's code had loaded
  // (features/personal/guest-start.tsx does the same on the device): the pass, then the page
  if (pathname === "/personal" && request.nextUrl.searchParams.get("guest") === "1") {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete("guest");
    const res = NextResponse.redirect(clean);
    if (!hasSession) res.cookies.set(GUEST_COOKIE, "1", { secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return res;
  }

  // a Personal Hisab link for a particular book (e.g. a reminder from "Office"): switch this
  // device to that book, then show the page without the parameter. The API checks it's theirs.
  const book = request.nextUrl.searchParams.get("book");
  if (hasSession && (pathname === "/personal" || pathname.startsWith("/personal/")) && book !== null) {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete("book");
    const res = NextResponse.redirect(clean);
    if (/^[a-f0-9]{24}$/.test(book)) res.cookies.set("mh_book", book, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    // and tell this device's own copy, which keeps to the book it was on (features/personal/offline/store.ts)
    if (/^[a-f0-9]{24}$/.test(book)) res.cookies.set("mh_open_book", book, { sameSite: "lax", path: "/", maxAge: 60 });
    return res;
  }

  // (the app's service worker keeping Personal Hisab as drawn without an account: public/sw.js "warm-guest")
  const guest = request.cookies.has(GUEST_COOKIE) || request.headers.get("x-mh-guest-shell") === "1";
  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !hasSession && !(isPersonal(pathname) && guest)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/register", "/", "/features", "/download", "/about", "/faq", "/benefits", "/how-it-works", "/glossary", "/guides", "/guides/:path*", "/org/:path*", "/onboarding/:path*", "/platform/:path*", "/account/:path*", "/invite/:path*", "/personal", "/personal/:path*", "/my-mandals", "/all-members"],
};
