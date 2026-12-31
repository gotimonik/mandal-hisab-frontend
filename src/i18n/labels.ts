import { FREQUENCY_LABEL, METHOD_LABEL, label } from "@/lib/format";
import type { Key, T } from "./core";
import { en } from "./dict/en";

/** "Cash", "UPI", "Bank transfer" … in the person's language (unknown methods fall back to the English label). */
export const methodLabel = (t: T, m: string | null | undefined) => (m && m in METHOD_LABEL ? t(`pay.method.${m}` as Key) : label(METHOD_LABEL, m));

/** "Monthly", "Every 2 weeks" … in the person's language. */
export const frequencyLabel = (t: T, f: string | null | undefined) => (f && f in FREQUENCY_LABEL ? t(`lbl.freq.${f}` as Key) : label(FREQUENCY_LABEL, f));

/** An expense category's name: the ones every Mandal starts with in the person's language, renamed ones as typed. */
export const expenseCategoryName = (t: T, c: { key: string; name: string }) => ((en.ecat as Record<string, string>)[c.key] === c.name ? t(`ecat.${c.key}` as Key) : c.name);
