import { describe, expect, it } from "vitest";
import { mondayOf, weekSpending, type RawEntry } from "@/features/personal/offline/model";

const e = (date: string, amountPaise: number, type = "expense") => ({ _id: date + type, type, date, amountPaise }) as unknown as RawEntry;

describe("a week's spending", () => {
  it("weeks start on Monday, across months and years", () => {
    expect(mondayOf("2026-12-30")).toBe("2026-12-28");
    expect(mondayOf("2026-12-28")).toBe("2026-12-28");
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    expect(mondayOf("2027-01-04")).toBe("2027-01-04");
  });
  it("compares with the same days of the week before until the week is over", () => {
    const rows = [e("2026-12-28", 100), e("2026-12-30", 200), e("2026-12-30", 900, "income"), e("2026-12-21", 50), e("2026-12-23", 60), e("2026-12-24", 7000), e("2026-12-20", 9999)];
    const now = weekSpending(rows, "2026-12-28", "2026-12-30");
    expect(now.days.map((d) => d.paise)).toEqual([100, 0, 200, 0, 0, 0, 0]);
    expect([now.spentPaise, now.beforePaise, now.over]).toEqual([300, 110, false]);
    const later = weekSpending(rows, "2026-12-28", "2027-01-20");
    expect([later.spentPaise, later.beforePaise, later.over]).toEqual([300, 7110, true]);
  });
});
