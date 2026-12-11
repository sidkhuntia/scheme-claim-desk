import { normalize } from "@/lib/clause/normalize";

// "Any number or date in a field must appear inside its quote." Each check answers one question:
// does the value the model reported show up in the words it quoted? A value worked out from the
// quote (30 days after the end date) does not, and is left for a person to enter.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthNo = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

export function datesIn(quote: string): string[] {
  const out: string[] = [];
  for (const m of quote.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\.?,?\\s+(\\d{4})`, "gi"))) {
    out.push(iso(Number(m[3]), monthNo(m[2]), Number(m[1])));
  }
  for (const m of quote.matchAll(new RegExp(`${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "gi"))) {
    out.push(iso(Number(m[3]), monthNo(m[1]), Number(m[2])));
  }
  for (const m of quote.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)) {
    out.push(iso(fullYear(Number(m[3])), Number(m[2]), Number(m[1])));
  }
  for (const m of quote.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push(m[0]);
  return out;
}

const UNITS: Record<string, number> = { lakh: 100_000, lac: 100_000, crore: 10_000_000, cr: 10_000_000, k: 1000 };

export function rupeesIn(quote: string): number[] {
  const out: number[] = [];
  for (const m of quote.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|crore|cr|k)?\b/gi)) {
    const n = Number(m[1].replaceAll(",", ""));
    if (Number.isFinite(n)) out.push(Math.round(n * (m[2] ? UNITS[m[2].toLowerCase()] : 1) * 100) / 100);
  }
  return out;
}

export function percentsIn(quote: string): number[] {
  return [...quote.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|per\s?cent)/gi)].map((m) => Number(m[1]));
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

export function countsIn(quote: string): number[] {
  const out = [...quote.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));
  for (const w of normalize(quote).split(/\W+/)) if (WORDS.includes(w)) out.push(WORDS.indexOf(w));
  return out;
}

export type ValueCheck =
  | { kind: "text"; value: string }
  | { kind: "texts"; value: string[] }
  | { kind: "date"; value: string }
  | { kind: "rupees"; value: number[] }
  | { kind: "percent"; value: number[] }
  | { kind: "count"; value: number }
  | { kind: "basis"; value: "pre_gst" | "post_gst" }
  | { kind: "flag" };

const BEFORE_GST = /\b(?:before|excl\w*|ex|without|net of|exclusive of)\W+(?:of\W+)?(?:gst|tax)/;
const AFTER_GST = /\b(?:incl\w*|with|after|plus|inclusive of)\W+(?:of\W+)?(?:gst|tax)/;

export function valueAppearsInQuote(check: ValueCheck, quote: string): boolean {
  const q = normalize(quote);
  if (!q) return false;
  switch (check.kind) {
    case "text":
      return q.includes(normalize(check.value));
    case "texts":
      return check.value.length > 0 && check.value.every((v) => q.includes(normalize(v)));
    case "date":
      return datesIn(quote).includes(check.value);
    case "rupees": {
      const found = rupeesIn(quote);
      return check.value.every((v) => found.includes(v));
    }
    case "percent": {
      const found = percentsIn(quote);
      return check.value.every((v) => found.includes(v));
    }
    case "count":
      return countsIn(quote).includes(check.value);
    case "basis":
      return check.value === "pre_gst" ? BEFORE_GST.test(q) : AFTER_GST.test(q);
    case "flag":
      return true;
  }
}
