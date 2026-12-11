import { parseProductName, type CatalogueItem } from "@/intake/mapping";

export type ItemMatch = { skuId: string } | { skuId: null; why: "none" | "several" };

// Matches the stock item names of a sales register to the catalogue. The register's name is
// usually the shorter one ("DISH WASH LIQUID 1L" for "Kiran Dish Wash Liquid 1 l"): every word of
// it must be in the item's name and the pack size must be equal. An item code typed as the name
// matches by code. Of several candidates the one with fewest extra words wins, if one does.
export function resolveItems(names: readonly string[], catalogue: readonly CatalogueItem[]): Map<string, ItemMatch> {
  const parsed = catalogue.map((item) => ({ item, ...parseProductName(item.name) }));
  const byCode = new Map(catalogue.flatMap((c) => (c.code ? [[c.code.toLowerCase(), c.id] as const] : [])));
  const out = new Map<string, ItemMatch>();

  for (const name of new Set(names)) {
    const coded = byCode.get(name.trim().toLowerCase());
    if (coded) {
      out.set(name, { skuId: coded });
      continue;
    }
    const asked = parseProductName(name);
    if (asked.words.length === 0) {
      out.set(name, { skuId: null, why: "none" });
      continue;
    }
    const fits = parsed
      .filter((c) => asked.words.every((w) => c.words.includes(w)))
      .filter((c) => !asked.pack || (c.pack && c.pack.family === asked.pack.family && c.pack.amount === asked.pack.amount))
      .map((c) => ({ id: c.item.id, extra: c.words.length - asked.words.length }));
    if (fits.length === 0) out.set(name, { skuId: null, why: "none" });
    else {
      const least = Math.min(...fits.map((f) => f.extra));
      const best = fits.filter((f) => f.extra === least);
      out.set(name, best.length === 1 ? { skuId: best[0].id } : { skuId: null, why: "several" });
    }
  }
  return out;
}
