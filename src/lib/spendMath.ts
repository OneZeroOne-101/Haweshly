/** JOD amounts: 2 decimal places, stable rounding. */
export function roundMoney2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Parses a non-negative money string (allows commas). Returns null if invalid or empty. */
export function parseMoneyJod(raw: string): number | null {
  const t = raw.trim().replace(/,/g, "").replace(/\s/g, "");
  if (t === "") return null;
  const n = Number.parseFloat(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return roundMoney2(n);
}

/** Parses a positive quantity (allows decimals, e.g. 1.5 kg). Returns null if invalid or empty. */
export function parsePositiveQuantity(raw: string): number | null {
  const t = raw.trim().replace(/,/g, "").replace(/\s/g, "");
  if (t === "" || t === ".") return null;
  const n = Number.parseFloat(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}
