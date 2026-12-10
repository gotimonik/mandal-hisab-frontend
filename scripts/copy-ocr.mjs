/**
 * Bill reading on the phone (src/features/personal/bill-ocr.ts) needs Tesseract's worker, its
 * engine (WebAssembly) and the English / Gujarati / Hindi language files. They're served from this
 * site — not a CDN — so the service worker can keep them and bills are read with no internet.
 * Copied from node_modules into public/ocr before every build and dev start (public/ocr is not committed).
 */
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "public", "ocr");
const nm = (...p) => join(root, "node_modules", ...p);

const files = [
  [nm("tesseract.js", "dist", "worker.min.js"), join(out, "worker.min.js")],
  // the LSTM-only engines (bill-ocr uses OEM.LSTM_ONLY); the phone picks the one it can run
  ...["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"].map((f) => [nm("tesseract.js-core", f), join(out, "core", f)]),
  ...["eng", "guj", "hin"].map((l) => [nm("@tesseract.js-data", l, "4.0.0_best_int", `${l}.traineddata.gz`), join(out, "lang", `${l}.traineddata.gz`)]),
];

mkdirSync(join(out, "core"), { recursive: true });
mkdirSync(join(out, "lang"), { recursive: true });
for (const [from, to] of files) {
  if (!existsSync(from)) throw new Error(`copy-ocr: missing ${from} — run npm install`);
  copyFileSync(from, to);
}
console.log(`copy-ocr: ${files.length} files → public/ocr`);
