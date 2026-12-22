/** Interest is rounded down to the last ₹10: ₹1,052.80 → collect ₹1,050, waive ₹2.80. */
const STEP_PAISE = 1000;

/** What to collect and what to waive; null when there is nothing to round (already round, or under ₹10). */
export function roundOff(duePaise: number): { collectPaise: number; waivePaise: number } | null {
  const collectPaise = Math.floor(duePaise / STEP_PAISE) * STEP_PAISE;
  const waivePaise = duePaise - collectPaise;
  return collectPaise > 0 && waivePaise > 0 ? { collectPaise, waivePaise } : null;
}

/** What is waived: only when ticked, and the amount is still the rounded one. */
export const waivedPaise = (ticked: boolean, duePaise: number, amountPaise: number) => {
  const r = roundOff(duePaise);
  return ticked && r && r.collectPaise === amountPaise ? r.waivePaise : 0;
};
