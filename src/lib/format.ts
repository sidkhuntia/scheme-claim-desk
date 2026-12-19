// Rupee amounts in Indian digit grouping: ₹3,61,978.70, and ₹62,400 when there are no paise.
// `fixed` always shows two decimals (₹62,400.00), so the amounts in a table column line up.
export function formatInr(paise: number, fixed = false): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  const grouped = rupees.toLocaleString("en-IN");
  return `${sign}₹${grouped}${rest === 0 && !fixed ? "" : `.${String(rest).padStart(2, "0")}`}`;
}

export const formatPercent = (bp: number) => `${bp / 100}%`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// 2026-12-28 as 28 Dec 2026
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// 2026-12 as Dec 2026
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

// A variance with its sign always shown: +₹26.40 where too much was given, -₹10 where too little,
// ₹0 for none. A true minus sign is not used, so the text copies into a spreadsheet as a number.
export function formatSignedInr(paise: number, fixed = false): string {
  if (paise === 0) return formatInr(0, fixed);
  return `${paise > 0 ? "+" : "-"}${formatInr(Math.abs(paise), fixed)}`;
}

// 1,234 in Indian grouping, for counts.
export const formatCount = (n: number): string => n.toLocaleString("en-IN");

// 2026-12-28 as 28 Dec, for a short date inside a table.
export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
