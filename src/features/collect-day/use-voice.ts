"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isNativeApp, nativeSpeech } from "@/lib/native-plugins";

/* The browser's speech recognition (Chrome / Android / Edge; not every phone has it). */
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const LOCALE: Record<string, string> = { gu: "gu-IN", hi: "hi-IN", en: "en-IN" };

/** errors that mean voice will never work in this browser (not a passing problem): remembered */
const NEVER = new Set(["service-not-allowed"]);
const BROKEN = "mh-voice-broken";

/** Can this browser listen (and hasn't it said it never will)? Read in the browser only. */
export function voiceAvailable() {
  try {
    if (localStorage.getItem(BROKEN) === "1") return false;
  } catch {
    /* storage blocked: just try */
  }
  return !!recognitionCtor();
}

/** What went wrong, in words the person can act on (keys under ph.entry). */
export function voiceErrorKey(error: string | null): "voiceErrBlocked" | "voiceErrNoService" | "voiceErrNetwork" | "voiceErrNoMic" | "voiceNo" | null {
  if (!error || error === "no-speech" || error === "aborted") return null;
  if (error === "not-allowed") return "voiceErrBlocked";
  if (error === "service-not-allowed") return "voiceErrNoService";
  if (error === "network") return typeof navigator !== "undefined" && navigator.onLine ? "voiceErrNoService" : "voiceErrNetwork";
  if (error === "audio-capture") return "voiceErrNoMic";
  return "voiceNo";
}

/** Say a name and an amount; `onText` gets what was heard. `supported` is false where the phone can't do it. */
export function useVoice(lang: string, onText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  }, [onText]);
  useEffect(() => {
    // in the app: the phone's own speech service (the web view has none); an app built without the
    // plugin answers "not implemented", and then there's simply no mic
    if (isNativeApp()) {
      let live = true;
      nativeSpeech()
        .available()
        .then((a) => live && setSupported(!!a.available))
        .catch(() => live && setSupported(false));
      return () => {
        live = false;
      };
    }
    // read once in the browser: the server can't know whether this phone has speech recognition
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(voiceAvailable());
  }, []);

  const startNative = useCallback(async () => {
    setError(null);
    const speech = nativeSpeech();
    try {
      const perm = await speech.requestPermissions();
      if (perm.speechRecognition !== "granted") return setError("not-allowed");
    } catch {
      return setError("not-allowed");
    }
    const listen = async (locale: string): Promise<void> => {
      setListening(true);
      try {
        const r = await speech.start({ language: locale, maxResults: 1, partialResults: false, popup: false });
        const text = r.matches?.[0] ?? "";
        if (text) cb.current(text);
      } catch (e) {
        const msg = String((e as Error)?.message ?? e).toLowerCase();
        // Gujarati / Hindi not offered on this phone: listen again in Indian English
        if (msg.includes("language") && locale !== "en-IN") return listen("en-IN");
        setError(msg.includes("no match") || msg.includes("didn't understand") || msg.includes("no speech") ? "no-speech" : msg.includes("permission") ? "not-allowed" : msg.includes("network") ? "network" : "other");
      } finally {
        setListening(false);
      }
    };
    await listen(LOCALE[lang] ?? "en-IN");
  }, [lang]);

  const start = useCallback(() => {
    if (isNativeApp()) return void startNative();
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    setError(null);
    const listen = (locale: string) => {
      const r = new Ctor();
      r.lang = locale;
      r.interimResults = false;
      r.maxAlternatives = 1;
      let failed: string | null = null;
      r.onresult = (e) => {
        const text = e.results[0]?.[0]?.transcript ?? "";
        if (text) cb.current(text);
      };
      r.onerror = (e) => {
        failed = e.error;
      };
      r.onend = () => {
        // Gujarati / Hindi not offered on this phone: listen again in Indian English
        if (failed === "language-not-supported" && locale !== "en-IN") return listen("en-IN");
        // "network" while the device is online: this browser has no speech service (Electron-based
        // and some privacy browsers) — it will never work here, so stop offering the mic
        if (failed && (NEVER.has(failed) || (failed === "network" && navigator.onLine))) {
          try {
            localStorage.setItem(BROKEN, "1");
          } catch {
            /* nothing to remember it in */
          }
          setSupported(false);
        }
        setError(failed);
        setListening(false);
      };
      rec.current = r;
      setListening(true);
      try {
        r.start();
      } catch {
        setListening(false);
      }
    };
    listen(LOCALE[lang] ?? "en-IN");
  }, [lang, startNative]);

  const stop = useCallback(() => {
    if (isNativeApp()) return void nativeSpeech().stop().catch(() => undefined);
    rec.current?.stop();
  }, []);
  return { supported, listening, error, start, stop };
}
