import type { Worker } from "tesseract.js";

/**
 * A second, closer look at the amount in a payment screenshot (Google Pay, PhonePe, Paytm …).
 *
 * The English reader doesn't know the ₹ sign: it drops it, or takes it for a digit, so "₹1,000"
 * can come out as "31,000". The Hindi reader does know it (it reads ₹ or र), so each amount is cut
 * out of the picture and read again: Hindi says whether it starts with ₹; if so, the sign is cut
 * off and only the digits are read. When the readings don't agree, the amount is marked "not sure"
 * and the person is asked to check it against the picture.
 */
export interface AmountLook {
  /** rupees, e.g. 1000 or 49.5 */
  value: number;
  sure: boolean;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Word {
  text: string;
  bbox: Box;
}
export interface Line {
  words: Word[];
  bbox: Box;
}

/** ₹1,000 · 31,000 · Z2,500 · 500/- : digits as money is written, with at most one odd character before. */
const MONEY = /^[^\d\s,.]{0,2}(\d{1,3}(?:,\d{2,3})+|\d{1,7})(\.\d{1,2})?(?:\/-)?$/;
const SIGN = /^[^\d]*[₹रર]/;
const num = (s: string): number | null => {
  const m = /(\d[\d,]*)(\.\d{1,2})?/.exec(s.replace(/\s+/g, "").replace(/[।|Il]/g, "1"));
  if (!m) return null;
  const v = Number((m[1] + (m[2] ?? "")).replace(/,/g, ""));
  return Number.isFinite(v) && v > 0 ? v : null;
};
/** written the way apps write money: 1,000 · 15,000 · 1,25,000 — never 1000 or 31,00 */
export const grouped = (s: string) => /^(\d{1,3}|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(s.replace(/\s+/g, ""));

/** Words that can be the amount: alone on their line or well apart from what's before; the biggest first. */
export function amountWords(lines: Line[]): Word[] {
  const out: Word[] = [];
  for (const l of lines) {
    l.words.forEach((w, i) => {
      if (!MONEY.test(w.text)) return;
      const h = w.bbox.y1 - w.bbox.y0;
      const prev = l.words[i - 1];
      // the ₹ on its own ("₹ 500") is read as a word of one odd character
      const sign = prev && prev.text.length <= 1 && !/[a-z0-9]/i.test(prev.text);
      const before = sign ? l.words[i - 2] : prev;
      const next = l.words[i + 1];
      const apart = !before || w.bbox.x0 - before.bbox.x1 > h * 1.5;
      if (apart && (!next || next.bbox.x0 - w.bbox.x1 > h * 1.5)) out.push(w);
    });
  }
  return out.sort((a, b) => b.bbox.y1 - b.bbox.y0 - (a.bbox.y1 - a.bbox.y0));
}

/** What the three readings say together. `whole`: as first read; `hindi`: read with ₹ known; `rest`: with the first shape cut off. */
export function decide(whole: string, hindi: string, rest: string): AmountLook | null {
  const w = whole.replace(/^[^\d]+/, "").replace(/\/-$/, "");
  const wv = num(w);
  if (wv === null) return null;
  const odd = /^[^\d]/.test(whole);
  if (SIGN.test(hindi) || odd) {
    const rv = num(rest);
    if (rv === null) return { value: wv, sure: false };
    // the first reading, as it is or without the digit it made of the ₹, must say the same
    const same = rv === wv || (!odd && rv === num(w.slice(1).replace(/^,/, "")));
    return { value: rv, sure: same && grouped(rest) };
  }
  const hv = num(hindi);
  return { value: wv, sure: hv === wv && grouped(w) };
}

/* ------------------------------------------------------------------ the picture */

const PAD = 14;

/** One word cut out of the picture in black on white, enlarged; and the same without its first shape. */
function cut(img: ImageBitmap, box: Box): { all: HTMLCanvasElement; rest: HTMLCanvasElement | null } | null {
  const h = box.y1 - box.y0;
  // some room to the left: the ₹ is often left out of the word
  const x0 = Math.max(0, Math.floor(box.x0 - h * 1.3));
  const y0 = Math.max(0, Math.floor(box.y0 - h * 0.25));
  const x1 = Math.min(img.width, Math.ceil(box.x1 + h * 0.2));
  const y1 = Math.min(img.height, Math.ceil(box.y1 + h * 0.3));
  const scale = Math.min(4, 60 / h);
  const c = document.createElement("canvas");
  c.width = Math.round((x1 - x0) * scale);
  c.height = Math.round((y1 - y0) * scale);
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g || !c.width || !c.height) return null;
  g.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  const gray = new Float32Array(c.width * c.height);
  let min = 255;
  let max = 0;
  for (let i = 0; i < gray.length; i++) {
    const v = 0.3 * d.data[i * 4] + 0.59 * d.data[i * 4 + 1] + 0.11 * d.data[i * 4 + 2];
    gray[i] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max - min < 40) return null;
  // the background is what most of the picture is; the ink is what's far from it
  const hist = new Array<number>(32).fill(0);
  for (const v of gray) hist[Math.min(31, v >> 3)]++;
  const bg = hist.indexOf(Math.max(...hist)) * 8 + 4;
  const far = Math.max(max - bg, bg - min);
  const ink = new Float32Array(gray.length);
  const cols = new Array<boolean>(c.width).fill(false);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const v = Math.min(1, Math.abs(gray[y * c.width + x] - bg) / far);
      ink[y * c.width + x] = v;
      if (v > 0.45) cols[x] = true;
    }
  // the separate shapes, left to right
  const shapes: { a: number; b: number }[] = [];
  for (let x = 0; x < c.width; x++) {
    if (!cols[x]) continue;
    const last = shapes[shapes.length - 1];
    if (last && last.b === x - 1) last.b = x;
    else shapes.push({ a: x, b: x });
  }
  // only what belongs to the amount: going left from its end, stop at a wide gap (another word)
  const wide = h * scale * 0.75;
  let first = shapes.length - 1;
  while (first > 0 && shapes[first].a - shapes[first - 1].b < wide) first--;
  const mine = shapes.slice(Math.max(0, first));
  if (!mine.length) return null;
  const draw = (from: number) => {
    const to = mine[mine.length - 1].b;
    const o = document.createElement("canvas");
    o.width = to - from + 1 + PAD * 2;
    o.height = c.height + PAD * 2;
    const og = o.getContext("2d")!;
    const od = og.createImageData(o.width, o.height);
    od.data.fill(255);
    for (let y = 0; y < c.height; y++)
      for (let x = from; x <= to; x++) {
        const at = ((y + PAD) * o.width + (x - from + PAD)) * 4;
        od.data[at] = od.data[at + 1] = od.data[at + 2] = 255 * (1 - ink[y * c.width + x]);
      }
    og.putImageData(od, 0, 0);
    return o;
  };
  return { all: draw(mine[0].a), rest: mine.length > 1 ? draw(mine[1].a) : null };
}

const linesOf = (blocks: unknown): Line[] =>
  ((blocks as { paragraphs: { lines: Line[] }[] }[] | null) ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

/**
 * The amount paid in this payment screenshot. `blocks`: the first reading, with its positions.
 * Leaves the worker reading Hindi, so call it last.
 */
export async function lookAtAmount(worker: Worker, file: Blob, blocks: unknown): Promise<AmountLook | null> {
  const { PSM } = await import("tesseract.js");
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    let words = amountWords(linesOf(blocks));
    // the big thin amount in the middle is sometimes taken for a drawing: read again looking for loose words
    const loose = async () => {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      return amountWords(linesOf((await worker.recognize(file, {}, { blocks: true, text: false })).data.blocks));
    };
    words = [...words, ...(await loose())].sort((a, b) => b.bbox.y1 - b.bbox.y0 - (a.bbox.y1 - a.bbox.y0));
    // the same place found by both readings: once
    const picked: Word[] = [];
    for (const w of words) if (!picked.some((p) => Math.abs(p.bbox.y0 - w.bbox.y0) < 20 && Math.abs(p.bbox.x1 - w.bbox.x1) < 20)) picked.push(w);
    const cuts = picked.slice(0, 3).flatMap((w) => {
      const c = cut(img, w.bbox);
      return c ? [{ w, c, rest: "", hindi: "" }] : [];
    });
    if (!cuts.length) return null;
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    for (const x of cuts) if (x.c.rest) x.rest = (await worker.recognize(x.c.rest)).data.text.trim();
    await worker.reinitialize("hin");
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    for (const x of cuts) x.hindi = (await worker.recognize(x.c.all)).data.text.trim();
    const looks = cuts.map((x) => decide(x.w.text, x.hindi, x.rest)).filter((l): l is AmountLook => !!l);
    if (!looks.length) return null;
    // two places in the picture saying the same amount settle it; two different sure ones don't
    const top = looks[0];
    const others = looks.slice(1);
    const sure = others.some((o) => o.value === top.value) || (top.sure && !others.some((o) => o.sure && o.value !== top.value));
    return { value: top.value, sure };
  } finally {
    img.close();
  }
}
