import { extractText, getDocumentProxy } from "unpdf";
import type { ExtractedDocument } from "./types";

export const MAX_DOCUMENT_PAGES = 60;

// Below this many non-whitespace characters per page (on average) the PDF is
// treated as scanned: a real text page carries hundreds, stray page numbers
// on an image-only scan carry a handful.
export const MIN_CHARS_PER_PAGE = 50;

export class DocumentTooLargeError extends Error {
  constructor(
    readonly pages: number,
    readonly limit = MAX_DOCUMENT_PAGES,
  ) {
    super(`Document has ${pages} pages, the limit is ${limit}`);
    this.name = "DocumentTooLargeError";
  }
}

export async function extractDocumentPages(data: Uint8Array): Promise<ExtractedDocument> {
  // pdf.js may take ownership of the buffer, so hand it a copy
  const pdf = await getDocumentProxy(new Uint8Array(data), { verbosity: 0 });
  try {
    if (pdf.numPages > MAX_DOCUMENT_PAGES) throw new DocumentTooLargeError(pdf.numPages);
    const { text } = await extractText(pdf);
    const pages = text.map((t, i) => ({ page: i + 1, text: t }));
    const chars = pages.reduce((n, p) => n + p.text.replace(/\s/g, "").length, 0);
    return { pages, hasTextLayer: pages.length > 0 && chars / pages.length >= MIN_CHARS_PER_PAGE };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
