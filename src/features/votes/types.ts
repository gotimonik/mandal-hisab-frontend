import { formatDate } from "@/lib/format";
import type { T } from "@/i18n/core";

/** A question put to the members (GET /orgs/:id/polls). */
export interface Poll {
  _id: string;
  question: string;
  details: string | null;
  /** null: Yes / No */
  options: string[] | null;
  secret: boolean;
  endsOn: string;
  state: "open" | "closed" | "cancelled";
  cancelReason: string | null;
  voted: number;
  of: number;
  canVote: boolean;
  iVoted: boolean;
  /** my own choice (open voting only) */
  mine: number | null;
  /** null: not shown yet */
  counts: number[] | null;
  votes: { name: string; option: number; entered: boolean }[] | null;
  /** admin only: who hasn't voted; `enter`: no login of their own, so the admin can enter it */
  waiting: { memberId: string; name: string; enter: boolean }[] | null;
}

export const optionsOf = (p: Pick<Poll, "options">, t: T): string[] => p.options ?? [t("vote.yes"), t("vote.no")];

/** The choice with the most votes; null when nobody voted or it is a tie. */
export function leader(counts: number[]): number | null {
  const top = Math.max(...counts);
  return top > 0 && counts.filter((n) => n === top).length === 1 ? counts.indexOf(top) : null;
}

/** The result for the Mandal's WhatsApp group (*text* is bold there). */
export function resultText(p: Poll, mandal: string, t: T): string {
  const counts = p.counts ?? [];
  const names = optionsOf(p, t);
  const best = leader(counts);
  return [
    `*${mandal}*`,
    t("vote.txtHead"),
    "",
    `*${p.question}*`,
    ...names.map((n, i) => `${i === best ? "✅" : "•"} ${n}: ${counts[i] ?? 0}`),
    "",
    t("vote.votedOf", { n: p.voted, of: p.of }),
  ].join("\n");
}

/** The question for the group, asking everyone to vote in the app. */
export const askText = (p: Poll, mandal: string, t: T, link: string) => [`*${mandal}*`, t("vote.txtAsk", { date: formatDate(p.endsOn) }), "", `*${p.question}*`, ...(p.details ? [p.details] : []), "", link].join("\n");
