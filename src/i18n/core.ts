/**
 * Tiny i18n: dictionaries are plain nested objects (English is the source of truth, Gujarati must
 * have every key). t("monthly.collectedIn", { month: "Oct 2026" }) fills {month}.
 * Money and numbers keep Indian formatting (₹1,00,000) in every language.
 */
import { en } from "./dict/en";

export type Lang = "en" | "gu" | "hi";
export const LANGS: { code: Lang; label: string; native: string }[] = [
  { code: "en", label: "English", native: "English" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
];
export const LANG_COOKIE = "mh_lang";
export const isLang = (v: unknown): v is Lang => v === "en" || v === "gu" || v === "hi";

type Leaves<T, P extends string = ""> = { [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`> }[keyof T & string];
export type Key = Leaves<typeof en>;
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Dict = Widen<typeof en>;


export type Vars = Record<string, string | number>;
export type T = (key: Key, vars?: Vars) => string;

function lookup(d: Dict, key: string): string | undefined {
  let cur: unknown = d;
  for (const part of key.split(".")) cur = (cur as Record<string, unknown> | undefined)?.[part];
  return typeof cur === "string" ? cur : undefined;
}

/** "1 members have" → "1 member has" (English only: the other languages' words don't match). */
const PLURAL = /(?<![\d.,/])1 (members|records|entries|installments|withdrawals|receipts|payments|requests|people|days|months|years|loans|votes|meetings|steps|changes|shares|accounts|numbers|schemes|donations|expenses|screenshots|EMIs)\b( have| are)?/g;
export function justOne(s: string) {
  return s.replace(PLURAL, (_, w: string, verb?: string) => `1 ${w === "people" ? "person" : w === "entries" ? "entry" : w.slice(0, -1)}${verb === " have" ? " has" : verb === " are" ? " is" : ""}`);
}

/**
 * Translator over one dictionary, falling back to English. Only English is bundled here;
 * Gujarati and Hindi are loaded by the server (./dicts) and handed to the browser only
 * for the language the person picked, so each page doesn't carry all three.
 */
export function translator(dict: Dict | undefined, defaults: Vars = { cur: "₹" }): T {
  return (key, vars) => {
    const raw = (dict ? lookup(dict, key) : undefined) ?? lookup(en, key) ?? key;
    const all = { ...defaults, ...vars };
    const text = raw.replace(/\{(\w+)\}/g, (_, k) => (all[k] !== undefined ? String(all[k]) : `{${k}}`));
    return vars && Object.values(vars).some((v) => v === 1 || v === "1") ? justOne(text) : text;
  };
}

/** Intl locale for month names etc. */
export const intlLocale = (lang: Lang) => (lang === "gu" ? "gu-IN" : lang === "hi" ? "hi-IN" : "en-IN");

/** "October 2026" / "ઑક્ટોબર 2026" for a YYYY-MM month */
export function monthName(lang: Lang, ym: string, style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat(intlLocale(lang), { month: style, year: "numeric", timeZone: "UTC", numberingSystem: "latn" }).format(new Date(`${ym}-01T00:00:00Z`));
}
