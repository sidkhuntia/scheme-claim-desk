import { describe, expect, it } from "vitest";
import { buildPdf } from "./__fixtures__/pdf";
import { extractDocumentPages, MAX_DOCUMENT_PAGES, DocumentTooLargeError } from "./extractPages";
import { verifyQuote } from "./verify";

const line = "The Company shall not be liable for treatment taken within thirty days.";

describe("extractDocumentPages", () => {
  it("returns one numbered entry per page", async () => {
    const policy = await extractDocumentPages(
      buildPdf([
        [line, "Second line (with brackets) and a back\\slash on page one."],
        ["Page two starts here and carries enough text to count as real content."],
        [line],
      ]),
    );
    expect(policy.hasTextLayer).toBe(true);
    expect(policy.pages.map((p) => p.page)).toEqual([1, 2, 3]);
    expect(policy.pages[0].text).toContain("Second line (with brackets) and a back\\slash");
    expect(policy.pages[1].text).toContain("Page two starts here");
  });

  it("feeds the verifier end to end", async () => {
    const policy = await extractDocumentPages(buildPdf([["Preamble that fills the first page with ordinary policy wording of some length."], [line]]));
    expect(verifyQuote("shall not be liable for treatment taken", policy)).toEqual({
      verified: true,
      page: 2,
      endPage: 2,
    });
  });

  it("flags a PDF with no text as having no text layer", async () => {
    const policy = await extractDocumentPages(buildPdf([null, null]));
    expect(policy.pages).toHaveLength(2);
    expect(policy.hasTextLayer).toBe(false);
  });

  it("treats a handful of stray characters per page as no text layer", async () => {
    const policy = await extractDocumentPages(buildPdf([["1"], ["2"], ["3"]]));
    expect(policy.hasTextLayer).toBe(false);
  });

  it("does not let one text page rescue a mostly image-only document", async () => {
    const policy = await extractDocumentPages(buildPdf([[line], null, null, null, null]));
    expect(policy.hasTextLayer).toBe(false);
  });

  it("accepts exactly the page limit and rejects one more", async () => {
    const page = [line];
    const ok = await extractDocumentPages(buildPdf(Array.from({ length: MAX_DOCUMENT_PAGES }, () => page)));
    expect(ok.pages).toHaveLength(MAX_DOCUMENT_PAGES);

    const tooBig = buildPdf(Array.from({ length: MAX_DOCUMENT_PAGES + 1 }, () => page));
    await expect(extractDocumentPages(tooBig)).rejects.toBeInstanceOf(DocumentTooLargeError);
    await expect(extractDocumentPages(tooBig)).rejects.toMatchObject({ pages: MAX_DOCUMENT_PAGES + 1, limit: 60 });
  });

  it("does not consume the caller's buffer", async () => {
    const data = buildPdf([[line]]);
    await extractDocumentPages(data);
    expect(data.byteLength).toBeGreaterThan(0);
    await expect(extractDocumentPages(data)).resolves.toMatchObject({ hasTextLayer: true });
  });
});
