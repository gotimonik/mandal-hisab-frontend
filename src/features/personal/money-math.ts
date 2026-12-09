/** The arithmetic behind the money tools (./tools), kept apart so it can be tested on its own. */

/** EMI for a loan: P·r·(1+r)^n / ((1+r)^n − 1), r monthly */
export function emi(principal: number, annualPct: number, months: number) {
  if (principal <= 0 || months <= 0) return { emi: 0, total: 0, interest: 0 };
  const r = annualPct / 12 / 100;
  const e = r === 0 ? principal / months : (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
  return { emi: e, total: e * months, interest: e * months - principal };
}
/** SIP: monthly amount at an expected yearly return, paid at the start of each month */
export function sip(monthly: number, annualPct: number, years: number) {
  const n = Math.round(years * 12);
  const r = annualPct / 12 / 100;
  const value = r === 0 ? monthly * n : monthly * (((1 + r) ** n - 1) / r) * (1 + r);
  return { invested: monthly * n, value, gain: value - monthly * n };
}
/** FD: compounded every quarter, as Indian banks do */
export function fd(principal: number, annualPct: number, years: number) {
  const value = principal * (1 + annualPct / 400) ** (4 * years);
  return { value, gain: value - principal };
}
