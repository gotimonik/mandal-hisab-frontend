"use server";

import { redirect } from "next/navigation";
import { apiCall } from "@/lib/server/api";
import { clearSession, setSession } from "@/lib/server/session";
import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "./api";
import { syncLanguageAfterSignIn } from "./lang";

export async function loginAction(input: { email: string; password: string }): Promise<ActionResult<null>> {
  try {
    const r = await apiCall<{ token: string; expiresAt: string; user?: { language?: string | null } }>("/auth/login", { method: "POST", body: input, token: null });
    await setSession(r.token, r.expiresAt);
    await syncLanguageAfterSignIn(r.token, r.user?.language);
  } catch (e) {
    return toActionError(e);
  }
  return { ok: true, data: null };
}

/**
 * Create the account. New accounts must verify their email before they can sign in, so the
 * user is only signed in straight away when the API says the email is already verified
 * (they registered from an invitation sent to that address).
 */
export async function registerAction(input: { name: string; email: string; phone?: string; password: string; inviteToken?: string }): Promise<ActionResult<{ verified: boolean }>> {
  try {
    const user = await apiCall<{ emailVerified: boolean }>("/auth/register", { method: "POST", body: input, token: null });
    if (!user.emailVerified) return { ok: true, data: { verified: false } };
    const r = await apiCall<{ token: string; expiresAt: string; user?: { language?: string | null } }>("/auth/login", { method: "POST", body: { email: input.email, password: input.password }, token: null });
    await setSession(r.token, r.expiresAt);
    await syncLanguageAfterSignIn(r.token, r.user?.language);
    return { ok: true, data: { verified: true } };
  } catch (e) {
    return toActionError(e);
  }
}

/** A nonce for one Google / Apple sign-in: the provider puts it in the ID token, the API checks it. */
export async function oauthNonceAction(): Promise<ActionResult<{ nonce: string }>> {
  try {
    return { ok: true, data: await apiCall<{ nonce: string }>("/auth/oauth/nonce", { method: "POST", body: {}, token: null }) };
  } catch (e) {
    return toActionError(e);
  }
}

/** Sign in — or sign up — with the ID token Google / Apple gave the browser or the app. */
export async function oauthLoginAction(input: { provider: "google" | "apple"; idToken: string; nonce: string; name?: string; code?: string; web?: "/login" | "/register"; intent?: "signin" | "signup" }): Promise<ActionResult<null>> {
  try {
    const r = await apiCall<{ token: string; expiresAt: string; user?: { language?: string | null } }>("/auth/oauth", { method: "POST", body: input, token: null });
    await setSession(r.token, r.expiresAt);
    await syncLanguageAfterSignIn(r.token, r.user?.language);
  } catch (e) {
    return toActionError(e);
  }
  return { ok: true, data: null };
}

/** Resend the verification link to someone who can't sign in yet. */
export async function resendVerificationEmailAction(email: string): Promise<ActionResult<null>> {
  try {
    await apiCall("/auth/resend-verification-email", { method: "POST", body: { email }, token: null });
    return { ok: true, data: null };
  } catch (e) {
    return toActionError(e);
  }
}

/** Delete the signed-in person's account (they typed DELETE), then forget the session. */
export async function deleteAccountAction(): Promise<ActionResult<null>> {
  try {
    await apiCall("/auth/delete-account", { method: "POST", body: { confirm: "DELETE" } });
  } catch (e) {
    return toActionError(e);
  }
  await clearSession();
  return { ok: true, data: null };
}

export async function logoutAction() {
  try {
    await apiCall("/auth/logout", { method: "POST", body: {} });
  } catch {
    // session may already be invalid
  }
  await clearSession();
  redirect("/login");
}

export async function forgotPasswordAction(input: { email: string }): Promise<ActionResult<null>> {
  try {
    await apiCall("/auth/forgot-password", { method: "POST", body: input, token: null });
    return { ok: true, data: null };
  } catch (e) {
    return toActionError(e);
  }
}

export async function resetPasswordAction(input: { token: string; password: string }): Promise<ActionResult<null>> {
  try {
    await apiCall("/auth/reset-password", { method: "POST", body: input, token: null });
    await clearSession();
    return { ok: true, data: null };
  } catch (e) {
    return toActionError(e);
  }
}

export async function verifyEmailAction(token: string): Promise<ActionResult<{ email: string | null }>> {
  try {
    const r = await apiCall<{ email?: string | null }>("/auth/verify-email", { method: "POST", body: { token }, token: null });
    return { ok: true, data: { email: r.email ?? null } };
  } catch (e) {
    return toActionError(e);
  }
}

export async function changePasswordAction(input: { currentPassword: string; newPassword: string }): Promise<ActionResult<null>> {
  try {
    await apiCall("/auth/change-password", { method: "POST", body: input });
    await clearSession();
    return { ok: true, data: null };
  } catch (e) {
    return toActionError(e);
  }
}
