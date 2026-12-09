"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isNativeApp, nativePlatform, nativeSpeech } from "@/lib/native-plugins";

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
/**
 * Where the phone has no voice for the language: Gujarati falls back to Hindi first — the numbers
 * and money words sound nearly the same ("એકસો વીસ" ≈ "एक सौ बीस"), far closer than English —
 * then Indian English.
 */
const FALLBACK: Record<string, string[]> = { "gu-IN": ["hi-IN", "en-IN"], "hi-IN": ["en-IN"], "en-IN": [] };
const nextLocale = (tried: string) => FALLBACK[tried]?.[0] ?? null;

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

  /** iPhone: Apple's recognizer keeps listening until told to stop, so we stop it after a pause */
  const iosFinish = useRef<(() => void) | null>(null);

  const startNative = useCallback(async () => {
    setError(null);
    const speech = nativeSpeech();
    try {
      const perm = await speech.requestPermissions();
      if (perm.speechRecognition !== "granted") return setError("not-allowed");
    } catch {
      return setError("not-allowed");
    }
    const wanted = LOCALE[lang] ?? "en-IN";

    if (nativePlatform() === "ios") {
      // iPhone: English only. Apple's recognizer has no Gujarati on most iPhones and mishears
      // Gujarati / Hindi amounts ("એકસો વીસ" came out as "100 be"); in English it is reliable.
      let locale = "en-IN";
      try {
        const { languages } = await speech.getSupportedLanguages();
        if (!languages.some((x) => x.replace("_", "-").toLowerCase() === "en-in")) locale = "en-US";
      } catch {
        /* list not available: Indian English */
      }
      let text = "";
      let pause: ReturnType<typeof setTimeout> | undefined;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(pause);
        clearTimeout(longest);
        iosFinish.current = null;
        void speech.stop().catch(() => undefined);
        void speech.removeAllListeners().catch(() => undefined);
        setListening(false);
        if (text.trim()) cb.current(text.trim());
        else setError("no-speech");
      };
      iosFinish.current = finish;
      await speech.removeAllListeners().catch(() => undefined);
      await speech.addListener("partialResults", (d) => {
        const t = d.matches?.[0];
        if (!t) return;
        text = t;
        clearTimeout(pause);
        pause = setTimeout(finish, 1600); // a short pause after speaking: that's the end
      });
      setListening(true);
      const longest = setTimeout(finish, 12_000); // never listen for ever
      try {
        await speech.start({ language: locale, maxResults: 1, partialResults: true, popup: false });
      } catch (e) {
        done = true;
        clearTimeout(longest);
        iosFinish.current = null;
        setListening(false);
        const msg = String((e as Error)?.message ?? e).toLowerCase();
        setError(msg.includes("permission") || msg.includes("denied") ? "not-allowed" : msg.includes("in use") ? "audio-capture" : "other");
      }
      return;
    }

    // Android: the phone's recognizer stops by itself after a pause and gives what it heard
    const listen = async (locale: string): Promise<void> => {
      setListening(true);
      try {
        const r = await speech.start({ language: locale, maxResults: 1, partialResults: false, popup: false });
        const text = r.matches?.[0] ?? "";
        if (text) cb.current(text);
        else setError("no-speech");
      } catch (e) {
        const msg = String((e as Error)?.message ?? e).toLowerCase();
        // Gujarati / Hindi not offered on this phone: listen again in Indian English
        const next = nextLocale(locale);
        if (msg.includes("language") && next) return listen(next);
        setError(msg.includes("no match") || msg.includes("didn't understand") || msg.includes("no speech") ? "no-speech" : msg.includes("permission") ? "not-allowed" : msg.includes("network") ? "network" : "other");
      } finally {
        setListening(false);
      }
    };
    await listen(wanted);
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
        const next = nextLocale(locale);
        if (failed === "language-not-supported" && next) return listen(next);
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
    if (isNativeApp()) {
      // iPhone: stopping is how the words get used
      if (iosFinish.current) return iosFinish.current();
      return void nativeSpeech().stop().catch(() => undefined);
    }
    rec.current?.stop();
  }, []);
  /** iPhone app: voice is in English only (say "milk 120 cash") */
  const englishOnly = typeof window !== "undefined" && isNativeApp() && nativePlatform() === "ios";
  return { supported, listening, error, start, stop, englishOnly };
}
