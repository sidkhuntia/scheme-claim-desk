// Parses an amount typed or exported in rupees ("1,23,456.70", "₹ 448.4", "Rs. 90") into integer
// paise, without going through floating point. Returns null for anything else, including more
// than two decimal places and negative numbers.
export function rupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/₹|rs\.?|inr/gi, "").replace(/,/g, "").trim();
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
  return Number.isSafeInteger(paise) ? paise : null;
}
