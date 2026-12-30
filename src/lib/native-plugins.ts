"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";
// Types only: the packages' web code (which would pull in the Firebase web SDK) is never bundled.
import type { FirebaseMessagingPlugin } from "@capacitor-firebase/messaging";
import type { NativeBiometricPlugin } from "@capgo/capacitor-native-biometric";

/** True inside the iOS / Android app. */
export const isNativeApp = () => typeof window !== "undefined" && Capacitor.isNativePlatform();
export const nativePlatform = () => Capacitor.getPlatform() as "ios" | "android" | "web";

let fm: FirebaseMessagingPlugin | undefined;
/** Push notifications (Firebase Cloud Messaging). Call only inside the app. */
export const messaging = () => (fm ??= registerPlugin<FirebaseMessagingPlugin>("FirebaseMessaging"));

let bio: NativeBiometricPlugin | undefined;
/** Face ID / Touch ID / fingerprint. Call only inside the app. */
export const biometric = () => (bio ??= registerPlugin<NativeBiometricPlugin>("NativeBiometric"));

let wp: { print(opts: { title?: string }): Promise<unknown> } | undefined;
/** Print / Save as PDF of the current page (the app's own native plugin). Call only inside the app. */
export const webPrint = () => (wp ??= registerPlugin<{ print(opts: { title?: string }): Promise<unknown> }>("WebPrint"));

interface AppShortcutsPlugin {
  set(opts: { items: { id: string; label: string; path: string }[] }): Promise<void>;
}
let sc: AppShortcutsPlugin | undefined;
/** Shortcuts shown when the app's icon is pressed and held (lib/app-shortcuts). False in versions without them, and on the website. */
export async function setAppShortcuts(items: { id: string; label: string; path: string }[]): Promise<boolean> {
  if (!isNativeApp() || !Capacitor.isPluginAvailable("AppShortcuts")) return false;
  try {
    await (sc ??= registerPlugin<AppShortcutsPlugin>("AppShortcuts")).set({ items });
    return true;
  } catch {
    return false;
  }
}

interface SharedImagePlugin {
  /** the picture waiting, once (base64 JPEG); empty when there's none */
  take(): Promise<{ data?: string }>;
  addListener(event: "shared", fn: () => void): Promise<{ remove: () => Promise<void> }>;
}
/** Can this app receive pictures shared from other apps? (Android, from the version with the plugin) */
export const canReceiveShares = () => isNativeApp() && Capacitor.isPluginAvailable("SharedImage");
let si: SharedImagePlugin | undefined;
/** Runs when a picture is shared to the app (also when that opened it). Does nothing in older versions and on iOS. */
export async function onSharedImage(fn: (picture: Blob) => void | Promise<void>): Promise<() => void> {
  if (!canReceiveShares()) return () => {};
  const plugin = (si ??= registerPlugin<SharedImagePlugin>("SharedImage"));
  const sub = await plugin.addListener("shared", async () => {
    const { data } = await plugin.take();
    if (!data) return;
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    await fn(new Blob([bytes], { type: "image/jpeg" }));
  });
  return () => void sub.remove();
}

/** The phone's own speech recognition (@capacitor-community/speech-recognition): Android's speech
 * service and Apple's Speech framework, since the app's web view has no voice typing of its own. */
export interface NativeSpeechPlugin {
  available(): Promise<{ available: boolean }>;
  start(options?: { language?: string; maxResults?: number; prompt?: string; popup?: boolean; partialResults?: boolean }): Promise<{ matches?: string[] }>;
  stop(): Promise<void>;
  checkPermissions(): Promise<{ speechRecognition: string }>;
  requestPermissions(): Promise<{ speechRecognition: string }>;
  getSupportedLanguages(): Promise<{ languages: string[] }>;
  addListener(event: "partialResults", fn: (d: { matches: string[] }) => void): Promise<{ remove: () => Promise<void> }>;
  removeAllListeners(): Promise<void>;
}
let sp: NativeSpeechPlugin | undefined;
/** Speech to text in the app. Call only inside the app; rejects if the app was built without the plugin. */
export const nativeSpeech = () => (sp ??= registerPlugin<NativeSpeechPlugin>("SpeechRecognition"));

/** Small app-only settings kept on the phone (lock on/off, prompt dismissed …). */
export async function getPref(key: string) {
  const { Preferences } = await import("@capacitor/preferences");
  return (await Preferences.get({ key })).value;
}
export async function setPref(key: string, value: string | null) {
  const { Preferences } = await import("@capacitor/preferences");
  if (value === null) await Preferences.remove({ key });
  else await Preferences.set({ key, value });
}

/** A very light tick, e.g. when a tab is chosen. No-op on the website. */
export function hapticTap() {
  if (!isNativeApp()) return;
  void import("@capacitor/haptics").then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light })).catch(() => {});
}

/** A light tap on the phone, e.g. after something was saved. No-op on the website. */
export function hapticSuccess() {
  if (!isNativeApp()) return;
  void import("@capacitor/haptics").then(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })).catch(() => {});
}
