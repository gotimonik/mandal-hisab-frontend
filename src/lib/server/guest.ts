import "server-only";
import { cookies, headers } from "next/headers";

/**
 * Personal Hisab without an account: no session, and the visitor chose to start without one — or
 * the app's service worker is keeping the screens for use offline without an account (src/proxy.ts).
 */
export async function isGuestVisit(): Promise<boolean> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return !c.has("mh_session") && (c.has("mh_guest") || h.get("x-mh-guest-shell") === "1");
}
