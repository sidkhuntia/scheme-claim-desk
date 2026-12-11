import { isIstDate, type SchemeType } from "@/engine";
import type { FieldKey } from "./fields";

// Text the person types on the rule card, turned into the same values the model reading produces,
// and back again to prefill the form.

export type Parsed = { ok: true; value: unknown } | { ok: false; message: string };

const fail = (message: string): Parsed => ({ ok: false, message });
const lines = (raw: string) => [...new Set(raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
const SLAB_LINE = /^(?:rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)\s*[:\-–,]?\s*(\d+(?:\.\d+)?)\s*%?$/i;

export function parseFieldInput(key: FieldKey, raw: string): Parsed {
  const text = raw.trim();
  switch (key) {
    case "schemeCode":
    case "freeSku":
      return text ? { ok: true, value: text } : fail("Enter a value.");
    case "validFrom":
    case "validTo":
    case "claimDeadline":
      return isIstDate(text) ? { ok: true, value: text } : fail("Enter a date as YYYY-MM-DD.");
    case "coveredSkus":
    case "excludedSkus": {
      const names = lines(raw);
      return names.length > 0 ? { ok: true, value: names } : fail("Enter at least one product, one per line.");
    }
    case "combinable":
      if (/^(yes|true)$/i.test(text)) return { ok: true, value: true };
      if (/^(no|false)$/i.test(text)) return { ok: true, value: false };
      return fail("Choose yes or no.");
    case "valueBasis":
      return text === "pre_gst" || text === "post_gst" ? { ok: true, value: text } : fail("Choose before or after GST.");
    case "slabs": {
      const slabs = [];
      for (const line of lines(raw)) {
        const m = SLAB_LINE.exec(line);
        if (!m) return fail(`Could not read "${line}". Write each slab as: 50000 2 (rupees, then percent).`);
        slabs.push({ minRupees: Number(m[1].replaceAll(",", "")), percent: Number(m[2]) });
      }
      if (slabs.length === 0) return fail("Enter at least one slab.");
      if (slabs.some((s) => !(s.minRupees > 0) || !(s.percent > 0) || s.percent > 100)) {
        return fail("Each slab needs a positive amount and a percent up to 100.");
      }
      return { ok: true, value: slabs };
    }
    case "percent": {
      const n = Number(text.replace("%", ""));
      return n > 0 && n <= 100 ? { ok: true, value: n } : fail("Enter a percent between 0 and 100.");
    }
    case "buyQty":
    case "freeQty": {
      const n = Number(text);
      return Number.isInteger(n) && n > 0 ? { ok: true, value: n } : fail("Enter a whole number above zero.");
    }
  }
}

export function toInputText(key: FieldKey, value: unknown): string {
  switch (key) {
    case "coveredSkus":
    case "excludedSkus":
      return (value as string[]).join("\n");
    case "slabs":
      return (value as { minRupees: number; percent: number }[]).map((s) => `${s.minRupees} ${s.percent}`).join("\n");
    case "combinable":
      return value ? "yes" : "no";
    default:
      return String(value);
  }
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

// How a value reads on the card.
export function describeValue(key: FieldKey, value: unknown): string {
  switch (key) {
    case "coveredSkus":
    case "excludedSkus":
      return (value as string[]).join(", ");
    case "slabs":
      return (value as { minRupees: number; percent: number }[]).map((s) => `${inr(s.minRupees)} and above: ${s.percent}%`).join("; ");
    case "combinable":
      return value ? "Yes" : "No";
    case "valueBasis":
      return value === "pre_gst" ? "Before GST" : "Including GST";
    case "percent":
      return `${value}%`;
    default:
      return String(value);
  }
}

export const SCHEME_TYPE_LABELS: Record<SchemeType | "unsupported", string> = {
  slab_monthly_value: "Slab discount on monthly purchase value",
  free_goods: "Free goods (buy some, get some free)",
  flat_percent: "Flat percent discount",
  unsupported: "Not supported yet",
};
