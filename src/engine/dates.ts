// All scheme and invoice dates are calendar dates in IST, written YYYY-MM-DD, so plain
// string comparison orders them.
export type IstDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIstDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// The IST calendar date of an instant. 2026-12-31T18:30:00Z is already 1 January in India.
export function istDateOf(instant: Date | string): IstDate {
  const t = typeof instant === "string" ? new Date(instant) : instant;
  if (Number.isNaN(t.getTime())) throw new RangeError(`not a timestamp: ${String(instant)}`);
  return new Date(t.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export const monthOf = (date: IstDate): string => date.slice(0, 7);

export const inWindow = (date: IstDate, validFrom: IstDate, validTo: IstDate): boolean =>
  date >= validFrom && date <= validTo;
