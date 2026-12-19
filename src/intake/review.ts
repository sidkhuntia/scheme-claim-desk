import type { Draft, DraftField } from "./draft";
import { FIELD_LABELS, REQUIRED_FIELDS, type FieldKey } from "./fields";
import { describeValue } from "./input";

// What the review workspace says about a field. These are the only labels a person sees.
export type ReviewLabel = "Source matched" | "Needs review" | "Entered manually" | "No source found" | "Confirmed";

export type ReviewTone = "ok" | "check" | "bad" | "neutral";

export const REVIEW_TONE: Record<ReviewLabel, ReviewTone> = {
  "Source matched": "ok",
  Confirmed: "ok",
  "Entered manually": "neutral",
  "Needs review": "check",
  "No source found": "bad",
};

// A field the circular's text backs is "Source matched". A reading taken from a picture, or whose
// quote does not state the value, "Needs review". A quote that is not in the circular, or no value
// at all, is "No source found". A person's own value is "Entered manually", or "Confirmed" when they
// agreed with the circular's quotation.
export function reviewLabel(field: DraftField | undefined): ReviewLabel {
  if (!field) return "No source found";
  switch (field.status) {
    case "verified":
      return "Source matched";
    case "transcribed":
      return "Needs review";
    case "unverified":
      return field.problem === "value_not_in_quote" ? "Needs review" : "No source found";
    case "user":
      return field.quote ? "Confirmed" : "Entered manually";
  }
}

export const isUnresolved = (label: ReviewLabel): boolean => label === "Needs review" || label === "No source found";

export const FIELD_GROUPS: readonly { id: string; title: string; keys: readonly FieldKey[] }[] = [
  { id: "identity", title: "Scheme", keys: ["schemeCode"] },
  { id: "dates", title: "Dates", keys: ["validFrom", "validTo", "claimDeadline"] },
  { id: "products", title: "Products", keys: ["coveredSkus", "excludedSkus", "freeSku"] },
  { id: "benefit", title: "Benefit", keys: ["slabs", "percent", "buyQty", "freeQty", "valueBasis"] },
  { id: "terms", title: "Conditions", keys: ["combinable"] },
];

// The fields a scheme carries, in review order and split into groups. Empty groups are dropped.
export function groupFields(keys: readonly FieldKey[]): { id: string; title: string; keys: FieldKey[] }[] {
  return FIELD_GROUPS.map((g) => ({ id: g.id, title: g.title, keys: g.keys.filter((k) => keys.includes(k)) })).filter(
    (g) => g.keys.length > 0,
  );
}

// The first field, in review order, that still needs a person: not yet matched, or a question the
// circular did not answer.
export function nextUnresolved(
  keys: readonly FieldKey[],
  draft: Draft,
  asked: ReadonlySet<FieldKey>,
  after?: FieldKey,
): FieldKey | null {
  const ordered = groupFields(keys).flatMap((g) => g.keys);
  const required: readonly FieldKey[] = draft.type === "unsupported" ? [] : REQUIRED_FIELDS[draft.type];
  // A field the circular does not carry only needs a person when it is required or a question was asked.
  const open = ordered.filter((k) => {
    const field = draft.fields[k];
    if (!field) return asked.has(k) || required.includes(k);
    return isUnresolved(reviewLabel(field));
  });
  if (open.length === 0) return null;
  if (after) {
    const i = ordered.indexOf(after);
    const next = open.find((k) => ordered.indexOf(k) > i);
    if (next) return next;
  }
  return open[0];
}

// One line about what the scheme gives, read from the draft. Null when the circular has not been read.
export function benefitSummary(draft: Draft): string | null {
  const f = draft.fields;
  switch (draft.type) {
    case "slab_monthly_value": {
      const slabs = f.slabs?.value as { minRupees: number; percent: number }[] | undefined;
      if (!slabs?.length) return null;
      const sorted = [...slabs].sort((a, b) => a.minRupees - b.minRupees);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const pct = (n: number) => `${n}%`;
      return sorted.length === 1
        ? `${pct(first.percent)} from ₹${first.minRupees.toLocaleString("en-IN")} a month`
        : `${pct(first.percent)} to ${pct(last.percent)} on monthly value`;
    }
    case "flat_percent": {
      const p = f.percent?.value as number | undefined;
      return p ? `${p}% on covered items` : null;
    }
    case "free_goods": {
      const buy = f.buyQty?.value as number | undefined;
      const free = f.freeQty?.value as number | undefined;
      return buy && free ? `Buy ${buy}, get ${free} free` : null;
    }
    case "unsupported":
      return null;
  }
}

export type FieldChange = {
  key: FieldKey;
  label: string;
  before: string | null;
  after: string | null;
  kind: "changed" | "added" | "removed";
};

// Field-by-field differences between two readings of the same scheme. Only values are compared, so
// a changed quotation with the same value is not a change.
export function compareDrafts(before: Draft, after: Draft, keys: readonly FieldKey[]): FieldChange[] {
  const out: FieldChange[] = [];
  for (const key of keys) {
    const a = before.fields[key];
    const b = after.fields[key];
    const av = a ? describeValue(key, a.value) : null;
    const bv = b ? describeValue(key, b.value) : null;
    if (av === bv) continue;
    out.push({
      key,
      label: FIELD_LABELS[key],
      before: av,
      after: bv,
      kind: av === null ? "added" : bv === null ? "removed" : "changed",
    });
  }
  return out;
}
