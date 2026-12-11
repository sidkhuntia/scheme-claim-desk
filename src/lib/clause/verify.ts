import { dropPageFurniture } from "./furniture";
import { dropWordHyphens, normalize, normalizeWithMap } from "./normalize";
import type { Normalized } from "./normalize";
import type { ExtractedDocument, QuoteCheck } from "./types";

// Verified means: the normalised quote is an exact substring of the normalised
// source text, or of it with letter-to-letter hyphens dropped from both sides. If the
// quote occurs more than once, the first occurrence wins.
export function verifyQuote(quote: string, policy: ExtractedDocument): QuoteCheck {
  const needle = normalize(quote);
  if (!needle) return { verified: false, reason: "empty_quote" };
  if (!policy.hasTextLayer) return { verified: false, reason: "no_text_layer" };

  let raw = "";
  const starts: { page: number; offset: number }[] = [];
  for (const p of dropPageFurniture(policy.pages)) {
    starts.push({ page: p.page, offset: raw.length });
    raw += `${p.text}\n`;
  }

  const pageOf = (offset: number) => starts.findLast((s) => s.offset <= offset)!.page;
  const find = (haystack: Normalized, term: string): QuoteCheck | undefined => {
    const at = haystack.text.indexOf(term);
    if (at === -1) return undefined;
    return {
      verified: true,
      page: pageOf(haystack.map[at]),
      endPage: pageOf(haystack.map[at + term.length - 1]),
    };
  };

  const full = normalizeWithMap(raw);
  return (
    find(full, needle) ??
    find(dropWordHyphens(full), dropWordHyphens(normalizeWithMap(quote)).text) ?? {
      verified: false,
      reason: "not_found",
    }
  );
}
