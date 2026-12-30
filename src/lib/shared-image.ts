/**
 * A picture shared into MandalHisab from another app (e.g. a payment screenshot): kept on this
 * device until the "Payment screenshot" page (/personal/shared) has used it, at most an hour —
 * long enough to sign in first. Put here by the Android app (native-shell) or by the service
 * worker for the installed website (public/sw.js: keep the names in step).
 */
const CACHE = "mh-shared-v1";
const KEY = "/__mh-shared";
const KEEP_MS = 3_600_000;
export const SHARED_PAGE = "/personal/shared";

const store = () => (typeof caches === "undefined" ? null : caches.open(CACHE));

export async function putSharedImage(blob: Blob) {
  await (await store())?.put(KEY, new Response(blob, { headers: { "Content-Type": blob.type || "image/jpeg", "X-At": String(Date.now()) } }));
}

export async function getSharedImage(): Promise<File | null> {
  try {
    const res = await (await store())?.match(KEY);
    if (!res) return null;
    if (Date.now() - Number(res.headers.get("X-At")) > KEEP_MS) {
      await dropSharedImage();
      return null;
    }
    const blob = await res.blob();
    return new File([blob], "screenshot", { type: blob.type });
  } catch {
    return null;
  }
}

export async function dropSharedImage() {
  await (await store()?.catch(() => null))?.delete(KEY);
}

/** What a screenshot said, handed to a Mandal's "I have paid" form, or to the admin's "Payment by screenshot" page (this tab only, used once). */
export interface PaidDetails {
  amount: string | null;
  date: string | null;
  reference: string | null;
  /** who paid, for an admin recording it */
  payer?: string | null;
}
const PAID = "mh:paid";
export function handOverPaid(orgId: string, p: PaidDetails) {
  try {
    sessionStorage.setItem(PAID, JSON.stringify({ orgId, ...p }));
  } catch {
    /* the form opens empty */
  }
}
export function takePaid(orgId: string): PaidDetails | null {
  try {
    const raw = sessionStorage.getItem(PAID);
    if (!raw) return null;
    sessionStorage.removeItem(PAID);
    const v = JSON.parse(raw) as PaidDetails & { orgId: string };
    return v.orgId === orgId ? { amount: v.amount, date: v.date, reference: v.reference, payer: v.payer } : null;
  } catch {
    return null;
  }
}
