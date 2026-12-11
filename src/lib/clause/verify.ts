import { dropPageFurniture } from "./furniture";
import { dropWordHyphens, normalize, normalizeWithMap } from "./normalize";
import type { Normalized } from "./normalize";
import type { DocumentPage, ExtractedDocument, QuoteCheck } from "./types";

// Where a verified quote sits in the page text the verifier searched (page furniture removed):
// offsets into that page's text. A quote that runs onto the next page is cut at the page's end.
export type QuoteSpan = { page: number; endPage: number; start: number; end: number };

export type Located = { found: true; span: QuoteSpan } | { found: false; reason: Extract<QuoteCheck, { verified: false }>["reason"] };

// The text the verifier searches: the document's pages without running headers and footers.
export const searchablePages = (document: ExtractedDocument): DocumentPage[] => dropPageFurniture(document.pages);

// Verified means: the normalised quote is an exact substring of the normalised
// source text, or of it with letter-to-letter hyphens dropped from both sides. If the
// quote occurs more than once, the first occurrence wins.
export function locateQuote(quote: string, policy: ExtractedDocument): Located {
  const needle = normalize(quote);
  if (!needle) return { found: false, reason: "empty_quote" };
  if (!policy.hasTextLayer) return { found: false, reason: "no_text_layer" };

  let raw = "";
  const starts: { page: number; offset: number; length: number }[] = [];
  for (const p of searchablePages(policy)) {
    starts.push({ page: p.page, offset: raw.length, length: p.text.length });
    raw += `${p.text}\n`;
  }

  const pageAt = (offset: number) => starts.findLast((s) => s.offset <= offset)!;
  const find = (haystack: Normalized, term: string): Located | undefined => {
    const at = haystack.text.indexOf(term);
    if (at === -1) return undefined;
    const first = haystack.map[at];
    const last = haystack.map[at + term.length - 1];
    const from = pageAt(first);
    const to = pageAt(last);
    return {
      found: true,
      span: {
        page: from.page,
        endPage: to.page,
        start: first - from.offset,
        end: Math.min(last + 1 - from.offset, from.length),
      },
    };
  };

  const full = normalizeWithMap(raw);
  return (
    find(full, needle) ??
    find(dropWordHyphens(full), dropWordHyphens(normalizeWithMap(quote)).text) ?? {
      found: false,
      reason: "not_found",
    }
  );
}

export function verifyQuote(quote: string, policy: ExtractedDocument): QuoteCheck {
  const located = locateQuote(quote, policy);
  return located.found
    ? { verified: true, page: located.span.page, endPage: located.span.endPage }
    : { verified: false, reason: located.reason };
}
