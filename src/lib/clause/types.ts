export type DocumentPage = { page: number; text: string };

export type ExtractedDocument = { pages: DocumentPage[]; hasTextLayer: boolean };

export type QuoteCheck =
  | { verified: true; page: number; endPage: number }
  | { verified: false; reason: "no_text_layer" | "not_found" | "empty_quote" };
