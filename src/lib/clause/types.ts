export type PolicyPage = { page: number; text: string };

export type ExtractedPolicy = { pages: PolicyPage[]; hasTextLayer: boolean };

export type QuoteCheck =
  | { verified: true; page: number; endPage: number }
  | { verified: false; reason: "no_text_layer" | "not_found" | "empty_quote" };
