import type { ComingMoney } from "@/lib/types";

/** When this much can be given: "now", a day (ISO), or null when it isn't in sight. The same rule as the backend's readyFor. */
export function readyWhen(paise: number, cashPaise: number, coming: ComingMoney[]): "now" | string | null {
  if (cashPaise >= paise) return "now";
  return coming.find((x) => cashPaise + x.totalPaise >= paise)?.date ?? null;
}
