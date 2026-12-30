import { expect, it } from "vitest";
import { readyWhen } from "@/lib/upad-queue";

const coming = [{ date: "2027-01-10", totalPaise: 500 }, { date: "2027-02-10", totalPaise: 1000 }];
it("says now, the first day there is enough, or not in sight", () => {
  expect(readyWhen(300, 300, coming)).toBe("now");
  expect(readyWhen(301, 300, coming)).toBe("2027-01-10");
  expect(readyWhen(1300, 300, coming)).toBe("2027-02-10");
  expect(readyWhen(1301, 300, coming)).toBeNull();
});
