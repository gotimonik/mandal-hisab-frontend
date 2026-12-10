/*
 * MandalHisab service worker — Personal Hisab without internet.
 *
 * Personal Hisab draws every page on the device from its own copy of the book (IndexedDB, see
 * src/features/personal/offline). What it still needs from the network is each page's HTML and
 * code. This worker keeps those:
 *
 * - /personal pages: network first; the last copy of each screen is kept and served offline
 *   (one copy per screen: a wallet's or category's id and the query don't matter — the page
 *   reads them from the address itself).
 * - /_next/static: the app's code and styles (their names change with every build): kept.
 * - "/" and "/start" (where the app opens): offline, they go to Personal Hisab when it's kept.
 *
 * - Without an account, without internet: a copy of every Personal Hisab screen drawn for a visitor
 *   without an account ("guest") is kept too (asked for by the app, "warm-guest"). Opened offline
 *   with nothing else kept on this device, the app opens that: Personal Hisab on this phone only,
 *   no sign-in and no internet needed (features/personal/offline). It holds nobody's data.
 *
 * Nothing else is touched: a Mandal's pages, the API and everything else always go to the network.
 * The page asks it to keep every Personal Hisab screen ahead of time ("warm"), and to forget
 * them all when someone signs out ("forget").
 */
const PAGES = "mh-personal-pages-v1";
const ASSETS = "mh-assets-v1";
/** Personal Hisab screens as drawn without an account (no one's data): kept through sign-outs */
const GUEST = "mh-guest-pages-v1";
const PERSONAL = /^\/personal(\/|$)/;

/** One kept copy per screen: ids → ":id", no query, no trailing slash. */
function pageKey(input) {
  const url = new URL(input, self.location.origin);
  const path = (url.pathname.replace(/\/+$/, "") || "/").replace(/^\/personal\/(wallets|categories)\/[a-f0-9]{24}$/, "/personal/$1/:id");
  return new URL(path, self.location.origin).href;
}

/** A page worth keeping: a real 200 page of this site, not a redirect (e.g. to sign in). */
const keepable = (res) => res && res.status === 200 && res.type === "basic" && !res.redirected && (res.headers.get("content-type") || "").includes("text/html");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // caches of older versions of this worker
      for (const name of await caches.keys()) if (name.startsWith("mh-") && name !== PAGES && name !== ASSETS && name !== GUEST) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

async function fromAssets(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === "basic") cache.put(request, res.clone());
  return res;
}

/** What shows when a Personal Hisab screen was never kept on this device. */
function notKept() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>MandalHisab — offline</title>
<style>html,body{height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;font-family:-apple-system,system-ui,sans-serif;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;text-align:center}a{display:inline-block;margin-top:16px;padding:12px 22px;border-radius:12px;background:#fff;color:#4338ca;font-weight:600;text-decoration:none}</style></head>
<body><div><h1>You're offline</h1><p>This page isn't saved on this device yet.<br>ઇન્ટરનેટ નથી — આ પાનું હજી આ ફોનમાં સચવાયું નથી.<br>इंटरनेट नहीं — यह पेज अभी इस फ़ोन में सहेजा नहीं है।</p><a href="/personal">Open Personal Hisab</a><p style="opacity:.8;font-size:13px;margin-top:14px">Personal Hisab works without internet once MandalHisab has been opened with internet on this device.</p></div>
<script>addEventListener("online",function(){location.reload()})</script></body></html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function personalPage(request) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(request);
    if (keepable(res)) await cache.put(pageKey(request.url), res.clone());
    return res;
  } catch {
    const kept = await cache.match(pageKey(request.url), { ignoreVary: true });
    if (kept) return kept;
    // a screen never opened here: the home page, if that's kept
    const home = await cache.match(pageKey("/personal"), { ignoreVary: true });
    if (home) return Response.redirect("/personal", 302);
    // nothing of this person's here: Personal Hisab without an account
    return (await guestPage(request.url)) ?? notKept();
  }
}

/** The screen as drawn without an account (or its home), if kept. */
async function guestPage(url) {
  const cache = await caches.open(GUEST);
  return (await cache.match(pageKey(url), { ignoreVary: true })) ?? (await cache.match(pageKey("/personal"), { ignoreVary: true })) ?? null;
}

/**
 * Where the app opens: offline, straight to Personal Hisab — this person's when it's kept, else
 * the one without an account; otherwise the app's own offline page.
 */
async function startPage(request) {
  try {
    return await fetch(request);
  } catch {
    const home = await (await caches.open(PAGES)).match(pageKey("/personal"), { ignoreVary: true });
    if (home) return Response.redirect("/personal", 302);
    return (await (await caches.open(GUEST)).match(pageKey("/personal"), { ignoreVary: true })) ? Response.redirect("/personal", 302) : Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(fromAssets(request));
  if (request.mode !== "navigate") return;
  if (PERSONAL.test(url.pathname)) return event.respondWith(personalPage(request));
  if (url.pathname === "/" || url.pathname === "/start") return event.respondWith(startPage(request));
});

/* ------------------------------------------------------------------ keeping pages ahead of time */

const ASSET_URL = /\/_next\/static\/[^"'\s)\\]+/g;

/**
 * Fetch and keep these Personal Hisab screens and everything their HTML loads. `guest`: as drawn
 * without an account (no cookies sent, so no one's details are in them), kept apart.
 */
async function warm(urls, guest = false) {
  const pages = await caches.open(guest ? GUEST : PAGES);
  const assets = await caches.open(ASSETS);
  for (const u of urls) {
    try {
      const res = await fetch(u, guest ? { credentials: "omit", redirect: "follow", headers: { Accept: "text/html", "X-MH-Guest-Shell": "1" } } : { credentials: "include", redirect: "follow", headers: { Accept: "text/html" } });
      if (!keepable(res)) continue;
      const html = await res.clone().text();
      await pages.put(pageKey(u), res);
      for (const a of new Set(html.match(ASSET_URL) || [])) {
        if (await assets.match(a)) continue;
        const r = await fetch(a).catch(() => null);
        if (r && r.ok) await assets.put(a, r);
      }
    } catch {
      // offline again, or the page failed: keep what we have
      return;
    }
  }
  // code from many old builds piles up: past a limit start again (the next warm-up refills it)
  if ((await assets.keys()).length > 800) await caches.delete(ASSETS);
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "warm" && Array.isArray(data.urls)) event.waitUntil(warm(data.urls.filter((u) => typeof u === "string" && PERSONAL.test(new URL(u, self.location.origin).pathname))));
  if (data.type === "warm-guest" && Array.isArray(data.urls)) event.waitUntil(warm(data.urls.filter((u) => typeof u === "string" && PERSONAL.test(new URL(u, self.location.origin).pathname)), true));
  // signing out: this person's screens go; the ones without an account hold nobody's data and stay
  if (data.type === "forget") event.waitUntil(caches.delete(PAGES));
});
