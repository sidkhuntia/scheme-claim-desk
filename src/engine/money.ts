// Money is integer paise throughout. Percentages are integer basis points (2% = 200).

// Rounds half up. Amounts are non-negative, so this equals half away from zero.
export function percentOf(paise: number, basisPoints: number): number {
  return Math.floor((paise * basisPoints + 5000) / 10000);
}

// A given discount within this many paise of the expected one counts as a match, so that
// an invoice rounded as a whole and a rule rounded per line do not raise false alarms.
export const ROUNDING_TOLERANCE_PAISE = 100;

export const withinTolerance = (a: number, b: number): boolean =>
  Math.abs(a - b) <= ROUNDING_TOLERANCE_PAISE;
