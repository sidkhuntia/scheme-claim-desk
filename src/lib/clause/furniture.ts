import { normalize } from "./normalize";
import type { DocumentPage } from "./types";

const EDGE_LINES = 3;
const BARE_PAGE_NUMBER = /^(?:page\s+)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$/i;

const linesOf = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

// "Page 3 of 40" and "Page 4 of 40" share a signature once digits are masked.
const signature = (line: string) => normalize(line).replace(/\d+/g, "#");

const isEdge = (i: number, length: number) => i < EDGE_LINES || i >= length - EDGE_LINES;

// Drops running headers and footers (an edge line whose signature appears at
// the edge of more than half the pages) and a bare page number on the first
// or last line. Only edge lines are ever touched.
export function dropPageFurniture(pages: DocumentPage[]): DocumentPage[] {
  const perPage = pages.map((p) => linesOf(p.text));

  const edgePages = new Map<string, number>();
  for (const lines of perPage) {
    const seen = new Set<string>();
    lines.forEach((line, i) => {
      if (isEdge(i, lines.length)) seen.add(signature(line));
    });
    for (const s of seen) edgePages.set(s, (edgePages.get(s) ?? 0) + 1);
  }
  const repeated = (line: string) => {
    const n = edgePages.get(signature(line)) ?? 0;
    return n >= 2 && n * 2 > pages.length;
  };

  return pages.map((p, k) => {
    const lines = perPage[k];
    const kept = lines.filter((line, i) => {
      if (!isEdge(i, lines.length)) return true;
      if ((i === 0 || i === lines.length - 1) && BARE_PAGE_NUMBER.test(line)) return false;
      return !repeated(line);
    });
    return { page: p.page, text: kept.join("\n") };
  });
}
