"use client";

/**
 * Reads the text off a bill photo right here on the phone (or computer) with Tesseract — free and
 * open source, nothing is sent to any AI service. The reader, its engine and the language files come
 * from this site (public/ocr, copied by scripts/copy-ocr.mjs) and are kept on the phone by the
 * service worker (public/sw.js), so bills are read with no internet too.
 *
 * English is always read; Gujarati or Hindi are added when the app is in that language.
 */

import { isPaymentScreen } from "./bill-text";
import type { AmountLook } from "./amount-look";

export type OcrStage = "loading" | "reading";

const LANGS: Record<string, string[]> = { en: ["eng"], gu: ["eng", "guj"], hi: ["eng", "hin"] };
const READABLE = ["image/jpeg", "image/png", "image/webp"];
/** where the reader's files are served (public/ocr) — kept on the phone for reading offline */
export const OCR_FILES = { worker: "/ocr/worker.min.js", core: "/ocr/core", lang: "/ocr/lang" };
const TIME_LIMIT_MS = 90_000;

export const canReadOnDevice = (file: File) => READABLE.includes(file.type) && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";

/** What was read: the words, and for a payment screenshot a closer look at its amount (./amount-look; null: none found). */
export interface DeviceRead {
  text: string;
  look?: AmountLook | null;
}

export async function readBillOnDevice(file: File, lang: string, onStage?: (stage: OcrStage, progress: number) => void): Promise<DeviceRead | null> {
  if (!canReadOnDevice(file)) return null;
  const { createWorker, OEM } = await import("tesseract.js");
  onStage?.("loading", 0);
  const work = (async () => {
    const worker = await createWorker(LANGS[lang] ?? LANGS.en, OEM.LSTM_ONLY, {
      workerPath: OCR_FILES.worker,
      corePath: OCR_FILES.core,
      langPath: OCR_FILES.lang,
      // load the worker file itself (not a copy), so the service worker can serve it offline
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) => onStage?.(m.status === "recognizing text" ? "reading" : "loading", m.progress ?? 0),
    });
    try {
      await worker.setParameters({ preserve_interword_spaces: "1" });
      const { data } = await worker.recognize(file, {}, { text: true, blocks: true });
      const text = data.text ?? "";
      if (!isPaymentScreen(text)) return { text };
      const { lookAtAmount } = await import("./amount-look");
      // couldn't look (e.g. offline without the Hindi reader kept): not found, so the person types it
      const look = await lookAtAmount(worker, file, data.blocks).catch(() => null);
      return { text, look };
    } finally {
      // always stop it, even when the time limit already gave up on it
      void worker.terminate().catch(() => {});
    }
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIME_LIMIT_MS);
  });
  try {
    return await Promise.race([work, timeout]);
  } catch (e) {
    console.warn("[bill-ocr]", e);
    return null;
  } finally {
    clearTimeout(timer);
    work.catch(() => {}); // a late failure after the time limit isn't an error for anyone
  }
}

/**
 * The files reading a bill needs on this phone, for the service worker to keep ahead of time:
 * the worker, the one engine this phone runs (as tesseract.js picks it) and the language files.
 */
export async function ocrFilesFor(lang: string): Promise<string[]> {
  // load the reader's own code once now (it's loaded only when a bill is read), so it's kept for offline
  await Promise.allSettled([import("tesseract.js"), import("./amount-look")]);
  let engine = "tesseract-core-lstm.wasm.js";
  try {
    const { simd, relaxedSimd } = await import("wasm-feature-detect");
    if (await relaxedSimd()) engine = "tesseract-core-relaxedsimd-lstm.wasm.js";
    else if (await simd()) engine = "tesseract-core-simd-lstm.wasm.js";
  } catch {
    /* can't tell: the plain one */
  }
  return [OCR_FILES.worker, `${OCR_FILES.core}/${engine}`, // Hindi always: it knows the ₹ sign in payment screenshots (./amount-look)
    ...[...new Set([...(LANGS[lang] ?? LANGS.en), "hin"])].map((l) => `${OCR_FILES.lang}/${l}.traineddata.gz`)];
}
