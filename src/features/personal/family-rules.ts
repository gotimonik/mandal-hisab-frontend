/**
 * A family book: one Personal Hisab book shared by several people. Who may do what in it — the
 * same rules as the API (personal-books.service `joinedMay`, personal.service `assertMyEntry`),
 * so a change that would be refused isn't made on the phone first.
 */
export interface Family {
  ownerId: string;
  max: number;
  /** everyone in it, the owner first */
  people: { _id: string; name: string }[];
  /** people who left: what they added stays */
  past: { _id: string; name: string }[];
  /** the link in use (only the owner gets it) */
  invite: { code: string; expiresAt: string } | null;
}

/** This person joined the book (someone else owns it). */
export const isJoined = (family: Family | null | undefined, me: string | null) => !!family && !!me && family.ownerId !== me;

/** Someone who joined adds money, marks bills paid, notes household days and udhar; what is set up is the owner's. */
export function joinedMay(method: string, what: string, id?: string, action?: string) {
  if (what === "entries" || what === "bills") return true;
  if (method !== "POST") return false;
  return (what === "reminders" || what === "household" || what === "udhar") && (!id || !!action);
}

/** Who added an entry (one noted before the book was shared is the owner's). */
export const addedBy = (e: { by?: string | null }, family: Family) => e.by ?? family.ownerId;

/** An entry is changed only by who added it; the owner looks after those of people who left. */
export function canChange(e: { by?: string | null }, family: Family | null | undefined, me: string | null) {
  if (!family) return true;
  const by = addedBy(e, family);
  return by === me || (family.ownerId === me && !family.people.some((p) => p._id === by));
}

/** The name of whoever added it; "" when they deleted their account. */
export const personName = (family: Family, id: string) => [...family.people, ...family.past].find((p) => p._id === id)?.name ?? "";

/** What each person spent in some days, most first; everyone in the book is listed. */
export function spentByPerson(entries: { type: string; date: string; amountPaise: number; by?: string | null }[], family: Family, from: string, to: string) {
  const sums = new Map(family.people.map((p) => [p._id, 0]));
  for (const e of entries) {
    if (e.type !== "expense" || e.date < from || e.date > to) continue;
    const by = addedBy(e, family);
    sums.set(by, (sums.get(by) ?? 0) + e.amountPaise);
  }
  return [...sums].map(([id, paise]) => ({ id, name: personName(family, id), paise, here: family.people.some((p) => p._id === id) })).sort((a, b) => b.paise - a.paise);
}
