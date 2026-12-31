import type { PWalletWithBalance } from "./types";

/** months from today to the goal's date (at least 1), or null with no date */
function monthsLeft(today: string, by: string | null) {
  if (!by) return null;
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = by.split("-").map(Number);
  const n = (y2 - y1) * 12 + (m2 - m1) + (d2 >= d1 ? 0 : -1);
  return by < today ? 0 : Math.max(1, n + (d2 >= d1 ? 0 : 1));
}

export function goalStatus(w: PWalletWithBalance, today: string) {
  const target = w.goal?.targetPaise ?? 0;
  const saved = Math.max(0, w.balancePaise);
  const left = Math.max(0, target - saved);
  const months = monthsLeft(today, w.goal?.by ?? null);
  return {
    target,
    saved,
    left,
    pct: target ? Math.min(100, Math.round((saved / target) * 100)) : 0,
    done: target > 0 && saved >= target,
    months,
    late: !!w.goal?.by && w.goal.by < today && saved < target,
    perMonth: months && left ? Math.ceil(left / months / 100) * 100 : null,
  };
}
