import type { ConfirmedRule } from "@/engine";
import type { Draft } from "./draft";

// Maps the circular's product wording to the distributor's catalogue. The match is plain text
// comparison: every word of the wording must be in the item's name, and a pack size in the wording
// must equal the item's pack size. A person sees every mapped item and can change the list.

export type CatalogueItem = { id: string; name: string; code?: string };

export type Mapping = { wording: string; skuIds: string[]; via: "match" | "user" };

export type MappingSet = { covered: Mapping[]; excluded: Mapping[]; free: Mapping | null };

export type MappingBlocker =
  | { code: "unmapped"; list: "covered" | "excluded" | "free"; wording: string }
  | { code: "free_not_one"; wording: string; count: number };

const FILLER = new Set([
  "all", "pack", "packs", "size", "sizes", "range", "the", "of", "and", "in", "only", "variant",
  "variants", "sku", "skus", "product", "products", "item", "items", "per", "with", "excluding",
  "except", "other", "than",
]);

const UNIT_BASE: Record<string, { family: "mass" | "volume"; factor: number }> = {
  g: { family: "mass", factor: 1 }, gm: { family: "mass", factor: 1 }, gms: { family: "mass", factor: 1 },
  gram: { family: "mass", factor: 1 }, grams: { family: "mass", factor: 1 },
  kg: { family: "mass", factor: 1000 }, kgs: { family: "mass", factor: 1000 },
  ml: { family: "volume", factor: 1 },
  l: { family: "volume", factor: 1000 }, ltr: { family: "volume", factor: 1000 }, lt: { family: "volume", factor: 1000 },
  litre: { family: "volume", factor: 1000 }, liter: { family: "volume", factor: 1000 },
  litres: { family: "volume", factor: 1000 }, liters: { family: "volume", factor: 1000 },
};

const PACK = /(\d+(?:\.\d+)?)\s*(kgs?|gms?|grams?|g|ml|ltr|lt|litres?|liters?|l)\b/gi;

type Pack = { family: "mass" | "volume"; amount: number };

export function parseProductName(text: string): { words: string[]; pack: Pack | null } {
  const lower = text.toLowerCase();
  let pack: Pack | null = null;
  const rest = lower.replace(PACK, (_, n: string, unit: string) => {
    const u = UNIT_BASE[unit];
    pack ??= { family: u.family, amount: Math.round(Number(n) * u.factor * 1000) / 1000 };
    return " ";
  });
  const words = rest
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w))
    .filter((w) => !FILLER.has(w));
  return { words, pack };
}

const samePack = (a: Pack, b: Pack | null) => !!b && a.family === b.family && a.amount === b.amount;

// Item ids whose name contains every word of the wording (ignoring words of the brand's own
// name, which item names often leave out) and the wording's pack size, if it has one.
export function matchWording(wording: string, catalogue: readonly CatalogueItem[], brandName = ""): string[] {
  const asked = parseProductName(wording);
  const brandWords = new Set(parseProductName(brandName).words);
  const needed = asked.words.filter((w) => !brandWords.has(w));
  if (needed.length === 0 && !asked.pack) return [];

  return catalogue
    .filter((item) => {
      const have = parseProductName(item.name);
      const words = new Set(have.words);
      return needed.every((w) => words.has(w)) && (!asked.pack || samePack(asked.pack, have.pack));
    })
    .map((item) => item.id);
}

const asList = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);

// First pass over a draft: match each wording. Wordings a person has already mapped by hand in
// `previous` keep their list.
export function mapDraft(
  draft: Draft,
  catalogue: readonly CatalogueItem[],
  brandName = "",
  previous?: MappingSet,
): MappingSet {
  const keep = (list: Mapping[] | undefined, wording: string) =>
    list?.find((m) => m.wording === wording && m.via === "user");
  const one = (list: Mapping[] | undefined, wording: string): Mapping =>
    keep(list, wording) ?? { wording, skuIds: matchWording(wording, catalogue, brandName), via: "match" };

  const free = draft.fields.freeSku?.value as string | undefined;
  return {
    covered: asList(draft.fields.coveredSkus?.value).map((w) => one(previous?.covered, w)),
    excluded: asList(draft.fields.excludedSkus?.value).map((w) => one(previous?.excluded, w)),
    free: free ? (previous?.free?.via === "user" && previous.free.wording === free ? previous.free : one(undefined, free)) : null,
  };
}

// A person's own list for one wording.
export function setMapping(set: MappingSet, list: "covered" | "excluded" | "free", wording: string, skuIds: string[]): MappingSet {
  const mapping: Mapping = { wording, skuIds: [...new Set(skuIds)], via: "user" };
  if (list === "free") return { ...set, free: mapping };
  return { ...set, [list]: set[list].map((m) => (m.wording === wording ? mapping : m)) };
}

// Ids a model suggests are only ever offered as a starting list: unknown ids are dropped, so a
// made-up item can never reach a rule.
export function checkSuggestion(suggested: readonly string[], catalogue: readonly CatalogueItem[]): string[] {
  const known = new Set(catalogue.map((c) => c.id));
  return [...new Set(suggested)].filter((id) => known.has(id));
}

export function mappingBlockers(set: MappingSet): MappingBlocker[] {
  const blockers: MappingBlocker[] = [];
  for (const list of ["covered", "excluded"] as const) {
    for (const m of set[list]) if (m.skuIds.length === 0) blockers.push({ code: "unmapped", list, wording: m.wording });
  }
  if (set.free) {
    if (set.free.skuIds.length === 0) blockers.push({ code: "unmapped", list: "free", wording: set.free.wording });
    else if (set.free.skuIds.length > 1) {
      blockers.push({ code: "free_not_one", wording: set.free.wording, count: set.free.skuIds.length });
    }
  }
  return blockers;
}

export function mappedSkus(set: MappingSet): Pick<ConfirmedRule, "coveredSkuIds" | "excludedSkuIds" | "freeSkuId"> {
  const ids = (list: Mapping[]) => [...new Set(list.flatMap((m) => m.skuIds))].sort();
  const covered = ids(set.covered);
  return {
    coveredSkuIds: covered,
    excludedSkuIds: ids(set.excluded),
    ...(set.free?.skuIds.length === 1 && { freeSkuId: set.free.skuIds[0] }),
  };
}
