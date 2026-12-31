"use server";

import { apiCall } from "@/lib/server/api";
import { toActionError } from "@/app/actions/api";
import type { ActionResult } from "@/lib/action-result";

/** Only what the offline Personal Hisab sends: its sync, entries, wallets, categories, settings, reminders and books. */
const PATHS = /^\/me\/personal\/(sync|settings|(entries|wallets|categories|books|occasions)(\/[a-f0-9]{24})?|reminders(\/[a-f0-9]{24}(\/(paid|later|skip))?)?|loans(\/[a-f0-9]{24}(\/(pay|extra))?)?|household(\/[a-f0-9]{24}(\/(days|pay))?)?|udhar(\/[a-f0-9]{24}(\/lines(\/[a-f0-9]{24})?)?)?)$/;

/**
 * Personal Hisab offline (features/personal/offline): one call to the API for a named book.
 * A change made offline is sent to the book it was made in, even if this device has switched
 * books since; null = the book this device is looking at (the mh_book cookie). The API checks
 * the book is the person's own.
 */
export async function personalApi<T = unknown>(input: { bookId: string | null; path: string; method: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown }): Promise<ActionResult<T>> {
  const pathOnly = input.path.split("?")[0];
  if (!PATHS.test(pathOnly) || (input.method === "GET") !== (pathOnly === "/me/personal/sync")) return { ok: false, error: "Not allowed" };
  if (input.bookId !== null && !/^[a-f0-9]{24}$/.test(input.bookId)) return { ok: false, error: "Not allowed" };
  try {
    const data = await apiCall<T>(input.path, {
      method: input.method,
      // DELETE carries a body only where the API asks for one (deleting a book: its name typed again)
      body: input.method === "POST" || input.method === "PATCH" ? (input.body ?? {}) : input.method === "DELETE" ? input.body : undefined,
      headers: input.bookId ? { "X-Personal-Book": input.bookId } : undefined,
    });
    return { ok: true, data };
  } catch (e) {
    return toActionError(e);
  }
}
