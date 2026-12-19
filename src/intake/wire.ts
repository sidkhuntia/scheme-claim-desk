import { jsonSchema } from "ai";
import { z } from "zod";
import type { SchemeType } from "@/engine";
import { ALLOWED_FIELDS, FIELD_KEYS, type FieldKey } from "./fields";

// What the model sends back: human units (rupees, percent) and a verbatim quote for every field.
// Nothing here is trusted. normaliseReading keeps what parses and drops the rest, so one bad
// field never costs the whole reading.

const MAX_QUOTE = 600;
const MAX_NAME = 120;
const MAX_NAMES = 40;

export const WIRE_TYPES = ["slab_monthly_value", "free_goods", "flat_percent", "other"] as const;

export type ReadField = { value: unknown; quote: string; page: number };

export type Reading = {
  type: SchemeType | "other";
  fields: Partial<Record<FieldKey, ReadField>>;
  transcript: string | null;
};

const fieldSchema = (value: Record<string, unknown>, description: string) => ({
  description,
  anyOf: [
    { type: "null" },
    {
      type: "object",
      properties: {
        value,
        quote: { type: "string", description: "The words that state this, copied exactly from the document" },
        page: { type: "integer", description: "Page number, starting at 1" },
      },
      required: ["value", "quote", "page"],
      additionalProperties: false,
    },
  ],
});

const text = { type: "string" };
const date = { type: "string", description: "YYYY-MM-DD" };
const int = { type: "integer" };
const names = { type: "array", items: text };

const PROPERTIES: Record<FieldKey, ReturnType<typeof fieldSchema>> = {
  schemeCode: fieldSchema(text, "The scheme's code or reference, exactly as printed"),
  validFrom: fieldSchema(date, "First day the scheme applies"),
  validTo: fieldSchema(date, "Last day the scheme applies. Null if only a relative period is given"),
  claimDeadline: fieldSchema(date, "Last day to submit the claim. Null if only a relative period is given"),
  coveredSkus: fieldSchema(names, "Product names or families covered, in the circular's own wording"),
  excludedSkus: fieldSchema(names, "Products or pack sizes excluded, in the circular's own wording"),
  combinable: fieldSchema({ type: "boolean" }, "true if combinable with other schemes, false if not. Null if not stated"),
  valueBasis: fieldSchema(
    { type: "string", enum: ["pre_gst", "post_gst"] },
    "Whether value is before or after GST. Null if the circular does not say",
  ),
  slabs: fieldSchema(
    {
      type: "array",
      items: {
        type: "object",
        properties: {
          minRupees: { type: "number", description: "Monthly value at which the slab starts, in rupees" },
          percent: { type: "number", description: "Discount percent for the slab" },
        },
        required: ["minRupees", "percent"],
        additionalProperties: false,
      },
    },
    "Monthly value slabs, lowest first",
  ),
  percent: fieldSchema({ type: "number" }, "Flat discount percent"),
  buyQty: fieldSchema(int, "Quantity that must be bought to earn the free quantity"),
  freeQty: fieldSchema(int, "Quantity given free"),
  freeSku: fieldSchema(text, "Name of the free product, only if it differs from the product bought"),
};

const BODY = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: WIRE_TYPES,
      description:
        "slab_monthly_value: percent discount by monthly purchase value slabs. free_goods: buy N get M free. flat_percent: one percent on the invoice value. other: anything else, for example a display contest or a gift",
    },
    ...PROPERTIES,
    transcript: {
      anyOf: [{ type: "null" }, { type: "string" }],
      description: "Only when the document is an image: all of its text, page by page. Null when text was given",
    },
  },
  required: ["type", ...FIELD_KEYS, "transcript"],
  additionalProperties: false,
};

export const readingSchema = () =>
  jsonSchema<Record<string, unknown>>(BODY as never, {
    validate: (value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? { success: true, value: value as Record<string, unknown> }
        : { success: false, error: new Error("not an object") },
  });

const iso = z.iso.date();
const name = z.string().trim().min(1).max(MAX_NAME);
const nameList = z.array(name).min(1).max(MAX_NAMES);
const positive = z.number().finite().positive();

const VALUES: Record<FieldKey, z.ZodType> = {
  schemeCode: name,
  validFrom: iso,
  validTo: iso,
  claimDeadline: iso,
  coveredSkus: nameList,
  excludedSkus: nameList,
  combinable: z.boolean(),
  valueBasis: z.enum(["pre_gst", "post_gst"]),
  slabs: z.array(z.object({ minRupees: positive, percent: positive })).min(1).max(20),
  percent: positive,
  buyQty: z.number().int().positive(),
  freeQty: z.number().int().positive(),
  freeSku: name,
};

export function normaliseReading(raw: Record<string, unknown>): Reading {
  const type = (WIRE_TYPES as readonly unknown[]).includes(raw.type) ? (raw.type as Reading["type"]) : "other";
  const allowed = type === "other" ? [] : ALLOWED_FIELDS[type];
  const fields: Reading["fields"] = {};

  for (const key of allowed) {
    const entry = raw[key] as { value?: unknown; quote?: unknown; page?: unknown } | null | undefined;
    if (!entry || typeof entry !== "object") continue;
    const value = VALUES[key].safeParse(entry.value);
    const quote = typeof entry.quote === "string" ? entry.quote.trim() : "";
    if (!value.success || !quote || quote.length > MAX_QUOTE) continue;
    const page = typeof entry.page === "number" && Number.isInteger(entry.page) && entry.page > 0 ? entry.page : 1;
    fields[key] = { value: value.data, quote, page };
  }

  const transcript = typeof raw.transcript === "string" && raw.transcript.trim() ? raw.transcript : null;
  return { type, fields, transcript };
}
