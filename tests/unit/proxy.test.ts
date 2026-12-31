import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const req = (path: string, signedIn: boolean) => new NextRequest(`https://mandalhisab.com${path}`, { headers: signedIn ? { cookie: "mh_session=abc; mh_org=123" } : {} });
const goesTo = (r: Response) => {
  const loc = r.headers.get("location");
  return loc ? new URL(loc).pathname + new URL(loc).search : null;
};

describe("sign in / create account when already signed in", () => {
  it("signed in: Sign in and Create account go into the app", () => {
    expect(goesTo(proxy(req("/login", true)))).toBe("/start");
    expect(goesTo(proxy(req("/register", true)))).toBe("/start");
  });

  it("signed in with an invitation link: straight to the invitation", () => {
    expect(goesTo(proxy(req("/register?next=%2Finvite%2Fabc123", true)))).toBe("/invite/abc123");
    expect(goesTo(proxy(req("/login?next=%2Fpersonal%3Fadd%3Dexpense", true)))).toBe("/personal?add=expense");
  });

  it("never follows next= off the site", () => {
    expect(goesTo(proxy(req("/login?next=%2F%2Fevil.example", true)))).toBe("/start");
    expect(goesTo(proxy(req("/login?next=https%3A%2F%2Fevil.example", true)))).toBe("/start");
  });

  it("signed out: the pages open as usual", () => {
    expect(goesTo(proxy(req("/login", false)))).toBeNull();
    expect(goesTo(proxy(req("/register?next=%2Finvite%2Fabc", false)))).toBeNull();
  });

  it("expired session: the sign-in page shows and the old cookie is removed (no loop)", () => {
    const r = proxy(req("/login?expired=1", true));
    expect(goesTo(r)).toBeNull();
    const cleared = r.headers.getSetCookie().join("; ");
    expect(cleared).toMatch(/mh_session=;/);
    expect(cleared).toMatch(/mh_org=;/);
  });

  it("a link to a particular Personal Hisab book switches this device to it", () => {
    const r = proxy(req("/personal/reminders?book=6aeab3065d2296a1b2c3d4e5", true));
    expect(goesTo(r)).toBe("/personal/reminders");
    expect(r.headers.getSetCookie().join("; ")).toMatch(/mh_book=6aeab3065d2296a1b2c3d4e5/);
    // junk is dropped, not stored
    const j = proxy(req("/personal?book=..%2Fx", true));
    expect(goesTo(j)).toBe("/personal");
    expect(j.headers.getSetCookie().join("; ")).not.toMatch(/mh_book/);
  });

  it("private pages still need a session", () => {
    expect(goesTo(proxy(req("/personal", false)))).toBe("/login?next=%2Fpersonal");
    expect(goesTo(proxy(req("/personal", true)))).toBeNull();
  });
});

describe("Personal Hisab without an account", () => {
  const guest = (path: string, signedIn = false) => new NextRequest(`https://mandalhisab.com${path}`, { headers: { cookie: signedIn ? "mh_session=abc; mh_guest=1" : "mh_guest=1" } });

  it("opens Personal Hisab without a session", () => {
    expect(goesTo(proxy(guest("/personal")))).toBeNull();
    expect(goesTo(proxy(guest("/personal/entries")))).toBeNull();
  });

  it("everything else still needs a session", () => {
    expect(goesTo(proxy(guest("/onboarding")))).toBe("/login?next=%2Fonboarding");
    expect(goesTo(proxy(guest("/org/abc")))).toBe("/login?next=%2Forg%2Fabc");
  });

  it("a tap before the page's code has loaded: gets the pass and opens it", () => {
    const res = proxy(req("/personal?guest=1", false));
    expect(goesTo(res)).toBe("/personal");
    expect(res.headers.get("set-cookie")).toMatch(/mh_guest=1;/);
    // someone signed in just gets their own
    const mine = proxy(req("/personal?guest=1", true));
    expect(goesTo(mine)).toBe("/personal");
    expect(mine.headers.get("set-cookie") ?? "").not.toMatch(/mh_guest=1/);
  });

  it("the app opens on it again next time", () => {
    const app = (cookie: string) => new NextRequest("https://mandalhisab.com/", { headers: { cookie, "user-agent": "Mozilla/5.0 MandalHisabApp" } });
    expect(goesTo(proxy(app("mh_guest=1")))).toBe("/personal");
    expect(goesTo(proxy(app("x=1")))).toBe("/login");
  });

  it("once signed in, the pass is removed", () => {
    const res = proxy(guest("/personal", true));
    expect(goesTo(res)).toBeNull();
    expect(res.headers.get("set-cookie")).toMatch(/mh_guest=;/);
  });
});

describe("Personal Hisab kept for use offline without an account", () => {
  it("the app's service worker gets Personal Hisab as drawn without an account", () => {
    const r = new NextRequest("https://mandalhisab.com/personal/entries", { headers: { "x-mh-guest-shell": "1" } });
    expect(goesTo(proxy(r))).toBeNull();
  });
  it("the same header opens nothing else", () => {
    const r = new NextRequest("https://mandalhisab.com/onboarding", { headers: { "x-mh-guest-shell": "1" } });
    expect(goesTo(proxy(r))).toBe("/login?next=%2Fonboarding");
  });
});
