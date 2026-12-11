import type { SchemeRule } from "@/engine";
import type { Draft, DraftField } from "@/intake/draft";
import type { FieldKey } from "@/intake/fields";

const SIMPLE = ["schemeCode", "validFrom", "validTo", "claimDeadline", "coveredSkus", "excludedSkus", "combinable", "valueBasis", "buyQty", "freeQty", "freeSku"] as const;

type Provenanced = { value: unknown; quote: string; page: number; source: "verified" | "user" };

// The rule card of a confirmed rule, in the units a person reads: rupees and percent.
export function draftOf(rule: SchemeRule): Draft {
  const fields: Draft["fields"] = {};
  const r = rule as unknown as Record<string, Provenanced | undefined>;
  const field = (f: Provenanced, value: unknown): DraftField => ({ value, quote: f.quote, page: f.page, status: f.source === "verified" ? "verified" : "user" });
  for (const key of SIMPLE) {
    const f = r[key];
    if (f) fields[key as FieldKey] = field(f, f.value);
  }
  if (rule.type === "slab_monthly_value") {
    fields.slabs = field(rule.slabs as unknown as Provenanced, rule.slabs.value.map((s) => ({ minRupees: s.minPaise / 100, percent: s.percentBp / 100 })));
  }
  if (rule.type === "flat_percent") fields.percent = field(rule.percentBp as unknown as Provenanced, rule.percentBp.value / 100);
  return { type: rule.type, fields, transcript: null };
}
