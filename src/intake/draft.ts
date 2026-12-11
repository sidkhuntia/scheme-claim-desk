import { schemeRuleSchema, type SchemeRule, type SchemeType } from "@/engine";
import { verifyQuote } from "@/lib/clause/verify";
import type { ExtractedDocument } from "@/lib/clause/types";
import {
  AMBIGUITY_QUESTIONS,
  ambiguityKeysFor,
  REQUIRED_FIELDS,
  type FieldKey,
} from "./fields";
import { valueAppearsInQuote, type ValueCheck } from "./quotes";
import type { Reading } from "./wire";

// verified: the quote is in the document's text layer and states the value.
// transcribed: the quote is only in the model's own transcript of an image, so a person has to
//   check it against the image before it counts.
// unverified: the quote is not in the document, or does not state the value.
// user: a person typed or confirmed it.
export type FieldStatus = "verified" | "transcribed" | "unverified" | "user";

export type FieldProblem = "quote_not_found" | "value_not_in_quote" | "no_text";

export type DraftField = {
  value: unknown;
  quote: string;
  page: number;
  status: FieldStatus;
  problem?: FieldProblem;
};

export type Draft = {
  type: SchemeType | "unsupported";
  fields: Partial<Record<FieldKey, DraftField>>;
  transcript: string | null;
  // Set when the model read the circular and it describes a scheme type the app does not support.
  // Absent on a circular that was never read.
  readAs?: "other_type";
};

export type Ambiguity = { key: "valueBasis" | "combinable"; question: string };

export type Blocker =
  | { code: "unsupported_type" }
  | { code: "missing"; key: FieldKey }
  | { code: "unverified"; key: FieldKey }
  | { code: "unchecked_transcript"; key: FieldKey }
  | { code: "ambiguity"; key: Ambiguity["key"] }
  | { code: "invalid"; message: string };

type Slab = { minRupees: number; percent: number };

function checksFor(key: FieldKey, value: unknown): ValueCheck[] {
  switch (key) {
    case "schemeCode":
    case "freeSku":
      return [{ kind: "text", value: value as string }];
    case "validFrom":
    case "validTo":
    case "claimDeadline":
      return [{ kind: "date", value: value as string }];
    case "coveredSkus":
    case "excludedSkus":
      return [{ kind: "texts", value: value as string[] }];
    case "combinable":
      return [{ kind: "flag" }];
    case "valueBasis":
      return [{ kind: "basis", value: value as "pre_gst" | "post_gst" }];
    case "slabs":
      return [
        { kind: "rupees", value: (value as Slab[]).map((s) => s.minRupees) },
        { kind: "percent", value: (value as Slab[]).map((s) => s.percent) },
      ];
    case "percent":
      return [{ kind: "percent", value: [value as number] }];
    case "buyQty":
    case "freeQty":
      return [{ kind: "count", value: value as number }];
  }
}

function checkField(
  key: FieldKey,
  field: { value: unknown; quote: string; page: number },
  document: ExtractedDocument,
  transcript: string | null,
): DraftField {
  const base = { value: field.value, quote: field.quote };
  const statesValue = checksFor(key, field.value).every((c) => valueAppearsInQuote(c, field.quote));

  if (document.hasTextLayer) {
    const found = verifyQuote(field.quote, document);
    if (!found.verified) return { ...base, page: field.page, status: "unverified", problem: "quote_not_found" };
    return statesValue
      ? { ...base, page: found.page, status: "verified" }
      : { ...base, page: found.page, status: "unverified", problem: "value_not_in_quote" };
  }

  if (!transcript) return { ...base, page: field.page, status: "unverified", problem: "no_text" };
  const found = verifyQuote(field.quote, { pages: [{ page: field.page, text: transcript }], hasTextLayer: true });
  if (!found.verified) return { ...base, page: field.page, status: "unverified", problem: "quote_not_found" };
  return statesValue
    ? { ...base, page: field.page, status: "transcribed" }
    : { ...base, page: field.page, status: "unverified", problem: "value_not_in_quote" };
}

export function buildDraft(reading: Reading, document: ExtractedDocument): Draft {
  if (reading.type === "other") {
    return { type: "unsupported", fields: {}, transcript: reading.transcript, readAs: "other_type" };
  }
  const fields: Draft["fields"] = {};
  for (const [key, field] of Object.entries(reading.fields) as [FieldKey, NonNullable<Reading["fields"][FieldKey]>][]) {
    fields[key] = checkField(key, field, document, reading.transcript);
  }
  return { type: reading.type, fields, transcript: reading.transcript };
}

export function ambiguitiesOf(draft: Draft): Ambiguity[] {
  if (draft.type === "unsupported") return [];
  return ambiguityKeysFor(draft.type)
    .filter((key) => !draft.fields[key])
    .map((key) => ({ key, question: AMBIGUITY_QUESTIONS[key] }));
}

const withField = (draft: Draft, key: FieldKey, field: DraftField | undefined): Draft => {
  const fields = { ...draft.fields };
  if (field) fields[key] = field;
  else delete fields[key];
  return { ...draft, fields };
};

// A value a person typed. The quote is optional: it records where they got it, not a claim that
// the circular says it.
export function setByUser(draft: Draft, key: FieldKey, value: unknown, quote = "", page = 1): Draft {
  return withField(draft, key, { value, quote, page, status: "user" });
}

// The person has compared a transcribed or unverified field with the document and agrees.
export function confirmField(draft: Draft, key: FieldKey): Draft {
  const field = draft.fields[key];
  return field ? withField(draft, key, { value: field.value, quote: field.quote, page: field.page, status: "user" }) : draft;
}

export function clearField(draft: Draft, key: FieldKey): Draft {
  return withField(draft, key, undefined);
}

const sourceOf = (f: DraftField) => (f.status === "verified" ? ("verified" as const) : ("user" as const));

function provenanced(draft: Draft, key: FieldKey, value?: (raw: unknown) => unknown) {
  const f = draft.fields[key];
  if (!f) return undefined;
  return { value: value ? value(f.value) : f.value, quote: f.quote, page: f.page, source: sourceOf(f) };
}

export function toRule(draft: Draft): { ok: true; rule: SchemeRule } | { ok: false; message: string } {
  if (draft.type === "unsupported") return { ok: false, message: "This scheme type is not supported." };
  const p = (key: FieldKey, value?: (raw: unknown) => unknown) => provenanced(draft, key, value);
  const bp = (percent: unknown) => Math.round((percent as number) * 100);

  const candidate = {
    type: draft.type,
    schemeCode: p("schemeCode"),
    validFrom: p("validFrom"),
    validTo: p("validTo"),
    coveredSkus: p("coveredSkus"),
    excludedSkus: p("excludedSkus"),
    claimDeadline: p("claimDeadline"),
    combinable: p("combinable"),
    valueBasis: p("valueBasis"),
    ...(draft.type === "slab_monthly_value" && {
      slabs: p("slabs", (raw) =>
        (raw as Slab[]).map((s) => ({ minPaise: Math.round(s.minRupees * 100), percentBp: bp(s.percent) })),
      ),
    }),
    ...(draft.type === "flat_percent" && { percentBp: p("percent", bp) }),
    ...(draft.type === "free_goods" && { buyQty: p("buyQty"), freeQty: p("freeQty"), freeSku: p("freeSku") }),
  };

  const parsed = schemeRuleSchema.safeParse(candidate);
  if (parsed.success) return { ok: true, rule: parsed.data };
  const issue = parsed.error.issues[0];
  return { ok: false, message: `${issue.path.join(".") || "rule"}: ${issue.message}` };
}

// Everything that stops a person from confirming this draft as a rule version.
export function confirmBlockers(draft: Draft): Blocker[] {
  if (draft.type === "unsupported") return [{ code: "unsupported_type" }];

  const blockers: Blocker[] = [];
  for (const key of REQUIRED_FIELDS[draft.type]) {
    if (!draft.fields[key]) blockers.push({ code: "missing", key });
  }
  for (const [key, field] of Object.entries(draft.fields) as [FieldKey, DraftField][]) {
    if (field.status === "unverified") blockers.push({ code: "unverified", key });
    if (field.status === "transcribed") blockers.push({ code: "unchecked_transcript", key });
  }
  for (const a of ambiguitiesOf(draft)) blockers.push({ code: "ambiguity", key: a.key });
  if (blockers.length > 0) return blockers;

  const rule = toRule(draft);
  return rule.ok ? [] : [{ code: "invalid", message: rule.message }];
}
