// Catalogue search by item code, item name or brand. The term goes into a PostgREST filter, so
// characters that mean something there are removed rather than escaped.
export const ITEM_PAGE_SIZE = 50;

export function cleanTerm(raw: string | undefined): string {
  return (raw ?? "")
    .replace(/[,()*%\\"':]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

// The `or` filter for items whose code or name contains the term, or whose brand is one of brandIds.
export function itemFilter(term: string, brandIds: readonly string[]): string {
  const parts = [`code.ilike.*${term}*`, `name.ilike.*${term}*`];
  if (brandIds.length > 0) parts.push(`brand_id.in.(${brandIds.join(",")})`);
  return parts.join(",");
}

export const parsePage = (raw: string | undefined): number => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
};
