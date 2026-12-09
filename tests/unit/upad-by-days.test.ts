import { describe, expect, it } from "vitest";
import { firstCycle } from "@/features/fund-loans/by-days";

/** Same sums as the server (mandal-hisab-backend tests/unit/upad-cycle.test.ts). */
const c20 = { days: {}, defaultDay: 20 }; // hapta due on the 20th
describe("upad by days: the first cycle's preview", () => {
  it("9 Dec, cycle on the 20th: 9–19 Dec is 11 of 30 days → ₹114.58 at the 20 Dec meeting, then ₹312.50", () => {
    expect(firstCycle(2_500_000, "1.25", "2026-12-09", c20)).toEqual({
      from: "2026-12-09",
      to: "2026-12-19",
      due: "2026-12-20",
      days: 11,
      cycleDays: 30,
      partPaise: 11_458,
      monthlyPaise: 31_250,
      full: false,
    });
  });

  it("given on or after the cycle day falls in the next cycle", () => {
    expect(firstCycle(2_500_000, "1.25", "2026-12-20", c20)).toMatchObject({ due: "2027-01-20", days: 31, cycleDays: 31, partPaise: 31_250, full: true });
    expect(firstCycle(2_500_000, "1.25", "2026-12-25", c20)).toMatchObject({ to: "2027-01-19", due: "2027-01-20", days: 26, cycleDays: 31, partPaise: 26_210 });
  });

  it("follows each month's hapta due date: 21st or 22nd, or moved from the 20th to the 22nd", () => {
    expect(firstCycle(2_500_000, "1.25", "2026-12-09", { days: {}, defaultDay: 22 })).toMatchObject({ due: "2026-12-22", days: 13, cycleDays: 30, partPaise: 13_542 });
    const moved = { days: { "2026-12": 20, "2027-01": 22 }, defaultDay: 22 };
    expect(firstCycle(2_500_000, "1.25", "2026-12-25", moved)).toMatchObject({ from: "2026-12-25", to: "2027-01-21", due: "2027-01-22", days: 28, cycleDays: 33, partPaise: 26_515 });
  });

  it("handles short months and bad input", () => {
    expect(firstCycle(300_000, "10", "2027-02-10", { days: {}, defaultDay: 5 })).toMatchObject({ due: "2027-03-05", days: 23, cycleDays: 28 }); // cycle 5 Feb – 4 Mar
    expect(firstCycle(0, "1", "2026-12-09", c20)).toBeNull();
    expect(firstCycle(100, "1", "", c20)).toBeNull();
  });
});
