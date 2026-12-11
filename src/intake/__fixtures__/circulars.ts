import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SchemeRule } from "@/engine";
import type { ExtractedDocument } from "@/lib/clause/types";
import type { FieldKey } from "../fields";

const DIR = join(process.cwd(), "samples/circulars");

type Expected = {
  circulars: {
    id: string;
    file: string;
    pages: string[];
    schemes: { schemeCode: string; version: number; rule: SchemeRule | null }[];
  }[];
};

const expected: Expected = JSON.parse(readFileSync(join(DIR, "expected.json"), "utf8"));

export const circularIds = expected.circulars.map((c) => c.id);

export function circular(id: string) {
  const c = expected.circulars.find((x) => x.id === id);
  if (!c) throw new Error(`no sample circular ${id}`);
  const bytes = new Uint8Array(readFileSync(join(DIR, c.file)));
  const contentType = c.file.endsWith(".jpg") ? "image/jpeg" : "application/pdf";
  const rule = c.schemes[0].rule;
  const document: ExtractedDocument = {
    pages: c.pages.map((text, i) => ({ page: i + 1, text })),
    hasTextLayer: contentType === "application/pdf",
  };
  return { id, bytes, contentType, rule, pages: c.pages, document };
}

type Field = { value: unknown; quote: string; page: number; source: "verified" | "user" };

// The rule's fields in the units a person reads: rupees and percent.
export function ruleFields(rule: SchemeRule): Partial<Record<FieldKey, Field>> {
  const out: Partial<Record<FieldKey, Field>> = {};
  const r = rule as Record<string, Field | string | undefined>;
  for (const key of [
    "schemeCode", "validFrom", "validTo", "claimDeadline", "coveredSkus", "excludedSkus",
    "combinable", "valueBasis", "buyQty", "freeQty", "freeSku",
  ] as const) {
    const f = r[key] as Field | undefined;
    if (f) out[key] = f;
  }
  if (rule.type === "slab_monthly_value") {
    out.slabs = {
      ...rule.slabs,
      value: rule.slabs.value.map((s) => ({ minRupees: s.minPaise / 100, percent: s.percentBp / 100 })),
    };
  }
  if (rule.type === "flat_percent") out.percent = { ...rule.percentBp, value: rule.percentBp.value / 100 };
  return out;
}

// What a careful model answers for this circular: every field the circular states, with its
// quote. Fields a person entered (not stated in the circular) come back null.
export function modelAnswer(id: string, transcribe = false): Record<string, unknown> {
  const { rule, pages } = circular(id);
  const answer: Record<string, unknown> = { type: rule?.type ?? "other", transcript: transcribe ? pages.join("\n") : null };
  const fields = rule ? ruleFields(rule) : {};
  for (const key of ["schemeCode", "validFrom", "validTo", "claimDeadline", "coveredSkus", "excludedSkus", "combinable", "valueBasis", "slabs", "percent", "buyQty", "freeQty", "freeSku"]) {
    const f = fields[key as FieldKey];
    answer[key] = f && f.source === "verified" ? { value: f.value, quote: f.quote, page: f.page } : null;
  }
  return answer;
}
