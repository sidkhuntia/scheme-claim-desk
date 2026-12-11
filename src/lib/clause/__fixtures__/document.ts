import type { ExtractedDocument } from "../types";

export const pagesOf = (...pages: string[]): ExtractedDocument => ({
  pages: pages.map((text, i) => ({ page: i + 1, text })),
  hasTextLayer: true,
});

export const SLAB_RULE =
  "Retailer-wise 2% discount applies only after purchases of 50,000 rupees of eligible products in a calendar month.";

export const EXCLUSION =
  "The distributor shall not claim any benefit on invoices dated after the scheme end date, except for orders booked before it.";

// Three pages with a running header, a "Page N of 3" footer, and a clause
// that runs from page 1 onto page 2.
export const threePageDocument = pagesOf(
  [
    "Sunrise Biscuits - Scheme Circular",
    "Section 4: Exclusions",
    "4.2 The distributor shall not claim any benefit on",
    "invoices dated after the scheme end date, except",
    "Page 1 of 3",
  ].join("\n"),
  [
    "Sunrise Biscuits - Scheme Circular",
    "for orders booked before it.",
    "4.3 Retailer-wise 2% discount applies only after purchases of 50,000",
    "rupees of eligible products in a calendar month.",
    "Page 2 of 3",
  ].join("\n"),
  [
    "Sunrise Biscuits - Scheme Circular",
    "Section 5: Claims procedure",
    "Page 3 of 3",
  ].join("\n"),
);
