import type { SchemeType } from "@/engine";

export const FIELD_KEYS = [
  "schemeCode",
  "validFrom",
  "validTo",
  "claimDeadline",
  "coveredSkus",
  "excludedSkus",
  "combinable",
  "valueBasis",
  "slabs",
  "percent",
  "buyQty",
  "freeQty",
  "freeSku",
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];

const COMMON: FieldKey[] = ["schemeCode", "validFrom", "validTo", "coveredSkus"];

export const REQUIRED_FIELDS: Record<SchemeType, readonly FieldKey[]> = {
  slab_monthly_value: [...COMMON, "slabs"],
  free_goods: [...COMMON, "buyQty", "freeQty"],
  flat_percent: [...COMMON, "percent"],
};

// Fields a scheme of this type can carry. Anything else the model reports is ignored.
export const ALLOWED_FIELDS: Record<SchemeType, readonly FieldKey[]> = {
  slab_monthly_value: [...COMMON, "excludedSkus", "claimDeadline", "combinable", "valueBasis", "slabs"],
  free_goods: [...COMMON, "excludedSkus", "claimDeadline", "combinable", "buyQty", "freeQty", "freeSku"],
  flat_percent: [...COMMON, "excludedSkus", "claimDeadline", "combinable", "valueBasis", "percent"],
};

export const FIELD_LABELS: Record<FieldKey, string> = {
  schemeCode: "Scheme code",
  validFrom: "Valid from",
  validTo: "Valid to",
  claimDeadline: "Claim deadline",
  coveredSkus: "Products covered",
  excludedSkus: "Products excluded",
  combinable: "Can be combined with other schemes",
  valueBasis: "Value basis",
  slabs: "Slabs",
  percent: "Discount",
  buyQty: "Buy quantity",
  freeQty: "Free quantity",
  freeSku: "Free product",
};

// Questions a circular often leaves unanswered. An answer is typed by a person, so it counts as theirs.
export const AMBIGUITY_QUESTIONS = {
  valueBasis: "Does the circular's value include GST?",
  combinable: "Can this scheme be combined with other schemes on the same invoice?",
} as const;

export const ambiguityKeysFor = (type: SchemeType): readonly ("valueBasis" | "combinable")[] =>
  type === "free_goods" ? ["combinable"] : ["valueBasis", "combinable"];
