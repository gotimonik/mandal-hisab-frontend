/**
 * Which member a payment screenshot is from. Banks write names their own way ("SHAH RAMESH K",
 * "Mr RAMESH SHAH"), so names are compared word by word. Whom the admin picked for a name before is
 * remembered on this device: it also settles names written in Gujarati or Hindi in the Mandal, and
 * money sent from a son's or wife's account.
 */
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\s]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !["mr", "mrs", "ms", "shri", "smt", "bhai", "ben"].includes(w))
    // "Rameshbhai" and "Ramesh" are the same person's name
    .map((w) => (w.length > 6 ? w.replace(/(bhai|ben|kumar)$/, "") : w));

/** 0 = nothing alike … 1 = every word of the member's name is in the payer's. */
export function nameMatch(payer: string, member: string): number {
  const p = new Set(words(payer));
  const m = words(member);
  if (!p.size || !m.length) return 0;
  const same = m.filter((w) => p.has(w)).length;
  return same / m.length;
}

export interface PayerRow {
  memberId: string;
  name: string;
  totalPaise: number;
}

/** The member it is most likely from, or null when that isn't clear (nobody alike, or two equally alike). */
export function likelyMember<T extends PayerRow>(rows: T[], payer: string | null, paise: number, remembered?: string): T | null {
  const known = remembered ? rows.find((r) => r.memberId === remembered) : undefined;
  if (known) return known;
  if (!payer) return null;
  const scored = rows.map((r) => ({ r, s: nameMatch(payer, r.name) })).filter((x) => x.s >= 0.5);
  if (!scored.length) return null;
  const top = Math.max(...scored.map((x) => x.s));
  // "Ramesh Patel" fits better than a member written only as "Ramesh"
  const longest = Math.max(...scored.filter((x) => x.s === top).map((x) => words(x.r.name).length));
  const best = scored.filter((x) => x.s === top && words(x.r.name).length === longest);
  // a surname or first name alone isn't enough, unless only one member has it and owes exactly this
  if (top < 1) return best.length === 1 && paise > 0 && best[0].r.totalPaise === paise ? best[0].r : null;
  if (best.length === 1) return best[0].r;
  const owing = best.filter((x) => paise > 0 && x.r.totalPaise === paise);
  return owing.length === 1 ? owing[0].r : null;
}

const key = (orgId: string) => `mh:payers:${orgId}`;
const norm = (payer: string) => words(payer).sort().join(" ");
const all = (orgId: string): Record<string, string> => {
  try {
    const v = JSON.parse(window.localStorage.getItem(key(orgId)) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
};
export const rememberedMember = (orgId: string, payer: string | null): string | undefined => (payer && norm(payer) ? all(orgId)[norm(payer)] : undefined);
export function rememberPayer(orgId: string, payer: string | null, memberId: string) {
  if (!payer || !norm(payer)) return;
  try {
    window.localStorage.setItem(key(orgId), JSON.stringify({ ...all(orgId), [norm(payer)]: memberId }));
  } catch {
    /* not remembered: picked again next time */
  }
}
