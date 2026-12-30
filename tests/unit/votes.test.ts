import { describe, expect, it } from "vitest";
import { askText, leader, resultText, type Poll } from "@/features/votes/types";
import { translator } from "@/i18n/core";
import { en } from "@/i18n/dict/en";

const t = translator(en);
const p = { _id: "1", question: "Hapta to ₹1,000?", details: null, options: null, secret: false, endsOn: "2027-01-03T00:00:00.000Z", state: "closed", cancelReason: null, voted: 12, of: 14, canVote: false, iVoted: true, mine: 0, counts: [9, 3], votes: null, waiting: null } as Poll;

describe("voting result", () => {
  it("has a leader only when one choice has the most votes", () => {
    expect([leader([9, 3]), leader([2, 5, 1]), leader([3, 3]), leader([0, 0])]).toEqual([0, 1, null, null]);
  });
  it("reads well in the group", () => {
    const s = resultText(p, "Shree Ganesh", t);
    expect(s).toContain("✅ Yes: 9");
    expect(s).toContain("• No: 3");
    expect(s).toContain("12 of 14 voted");
    expect(resultText({ ...p, counts: [4, 4] }, "M", t)).not.toContain("✅");
    expect(askText({ ...p, details: "Back in 10 months" }, "M", t, "https://x/votes")).toMatch(/Hapta to ₹1,000\?\*\nBack in 10 months\n\nhttps/);
  });
});
