import { createHash } from "node:crypto";

export const FIELDS = [
  "date",
  "voucherNo",
  "retailer",
  "item",
  "qty",
  "freeQty",
  "rate",
  "gross",
  "discount",
  "gst",
  "voucherType",
] as const;

export type Field = (typeof FIELDS)[number];

export const REQUIRED: readonly Field[] = ["date", "voucherNo", "retailer", "item", "qty", "rate"];

export const FIELD_LABELS: Record<Field, string> = {
  date: "Invoice date",
  voucherNo: "Voucher or invoice number",
  retailer: "Retailer (party name)",
  item: "Stock item",
  qty: "Quantity",
  freeQty: "Free quantity",
  rate: "Rate",
  gross: "Gross amount",
  discount: "Discount given",
  gst: "GST amount",
  voucherType: "Voucher type",
};

// Column index per field, or null when the file has no such column.
export type ColumnMapping = Record<Field, number | null>;

const ALIASES: Record<Field, string[]> = {
  date: ["date", "voucher date", "invoice date", "bill date", "inv date"],
  voucherNo: ["voucher no", "voucher number", "voucher no.", "invoice no", "invoice number", "bill no", "vch no", "inv no"],
  retailer: ["particulars", "buyer name", "buyer", "party name", "party", "customer", "customer name", "retailer", "retailer name", "name of party"],
  item: ["stock item", "item", "item name", "product", "product name", "description", "name of item"],
  qty: ["qty", "quantity", "billed qty", "billed quantity", "qty billed", "sold qty"],
  freeQty: ["free qty", "free quantity", "bonus qty", "bonus quantity", "free", "bonus", "scheme qty"],
  rate: ["rate", "rate per unit", "unit price", "price", "unit rate", "rate per case"],
  gross: ["gross amount", "gross", "gross value", "basic amount", "basic value"],
  discount: ["discount", "scheme disc", "scheme discount", "disc", "disc amount", "discount amount", "trade discount"],
  gst: ["gst", "gst amount", "gst amt", "tax", "tax amount"],
  voucherType: ["voucher type", "vch type"],
};

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function suggestMapping(header: readonly string[]): ColumnMapping {
  const names = header.map(clean);
  const mapping = Object.fromEntries(FIELDS.map((f) => [f, null])) as ColumnMapping;
  const used = new Set<number>();
  for (const field of FIELDS) {
    for (const alias of ALIASES[field].map(clean)) {
      const at = names.findIndex((n, i) => n === alias && !used.has(i));
      if (at !== -1) {
        mapping[field] = at;
        used.add(at);
        break;
      }
    }
  }
  return mapping;
}

export const missingFields = (mapping: ColumnMapping): Field[] => REQUIRED.filter((f) => mapping[f] === null);

const matched = (mapping: ColumnMapping) => FIELDS.filter((f) => mapping[f] !== null).length;

// The header is the row among the first 30 that matches the most known column names; Tally and
// Excel exports often have the distributor's name and a title above it.
export function findHeader(rows: readonly string[][]): { index: number; mapping: ColumnMapping } | null {
  let best: { index: number; mapping: ColumnMapping } | null = null;
  rows.slice(0, 30).forEach((row, index) => {
    const mapping = suggestMapping(row);
    if (matched(mapping) >= 4 && (!best || matched(mapping) > matched(best.mapping))) best = { index, mapping };
  });
  return best;
}

// Two exports with the same header row are the same layout, so a mapping the person confirmed once
// is recognised the next time.
export function layoutSignature(header: readonly string[]): string {
  return createHash("sha256").update(header.map(clean).join("|")).digest("hex").slice(0, 32);
}

export function validateMapping(mapping: ColumnMapping, columns: number): string | null {
  const used = new Set<number>();
  for (const f of FIELDS) {
    const at = mapping[f];
    if (at === null) continue;
    if (!Number.isInteger(at) || at < 0 || at >= columns) return `${FIELD_LABELS[f]} points at a column that does not exist.`;
    if (used.has(at)) return "Two fields point at the same column.";
    used.add(at);
  }
  const missing = missingFields(mapping);
  return missing.length ? `Choose a column for: ${missing.map((f) => FIELD_LABELS[f]).join(", ")}.` : null;
}
