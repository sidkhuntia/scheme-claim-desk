import { describe, expect, it } from "vitest";
import { EXCLUSION, SLAB_RULE, policyOf, threePagePolicy } from "./__fixtures__/policy";
import { dropPageFurniture } from "./furniture";
import { verifyQuote } from "./verify";

const found = (page: number, endPage = page) => ({ verified: true, page, endPage });
const missing = { verified: false, reason: "not_found" };

describe("verifyQuote", () => {
  it("verifies a quote on one page and reports the page", () => {
    const policy = policyOf("intro text", `Section 4. ${EXCLUSION} More.`);
    expect(verifyQuote(EXCLUSION, policy)).toEqual(found(2));
  });

  it("matches across ligatures", () => {
    const policy = policyOf("The bene\ufb01t is payable after the signi\ufb01cant delay.");
    expect(verifyQuote("the benefit is payable after the significant delay", policy)).toEqual(found(1));
    expect(
      verifyQuote(
        "The bene\ufb01t is payable",
        policyOf("The benefit is payable after the delay."),
      ),
    ).toEqual(found(1));
  });

  it("matches curly quotes against straight ones, both ways", () => {
    const curly = policyOf("The Retailer\u2019s \u201cmonthly value\u201d begins on invoice date.");
    expect(verifyQuote(`The Retailer's "monthly value" begins`, curly)).toEqual(found(1));
    const straight = policyOf(`The Retailer's "monthly value" begins on invoice date.`);
    expect(verifyQuote("The Retailer\u2019s \u201cmonthly value\u201d begins", straight)).toEqual(found(1));
  });

  it("matches a word hyphenated at a line end", () => {
    const policy = policyOf("This exclu-\nsion applies to all biscuit pack-\nets unless an order is booked.");
    expect(verifyQuote("This exclusion applies to all biscuit packets unless", policy)).toEqual(found(1));
  });

  it("does not need the line-end hyphen to be in the quote, and accepts it if it is", () => {
    const policy = policyOf("This exclu-\nsion applies.");
    expect(verifyQuote("exclu-\nsion applies", policy)).toEqual(found(1));
  });

  it("matches a compound hyphenated at a line end whether or not the quote keeps its hyphen", () => {
    const policy = policyOf("Not valid for non-\nreturnable packs or pre-\nexisting stock.");
    expect(verifyQuote("valid for non-returnable packs", policy)).toEqual(found(1));
    expect(verifyQuote("valid for nonreturnable packs", policy)).toEqual(found(1));
    expect(verifyQuote("packs or pre-existing stock", policy)).toEqual(found(1));
  });

  it("matches a compound written with its hyphen when the quote drops it", () => {
    const policy = policyOf("Not valid for non-returnable packs.");
    expect(verifyQuote("valid for nonreturnable packs", policy)).toEqual(found(1));
  });

  it("still tells numbers apart: a hyphenated range is not the joined number", () => {
    const policy = policyOf("Slab 10-15 cases earns 2%.");
    expect(verifyQuote("slab 1015 cases", policy)).toEqual(missing);
    expect(verifyQuote("slab 10\u201315 cases", policy)).toEqual(found(1));
  });

  it("matches apostrophe variants the extractor may emit", () => {
    const policy = policyOf("The distributor\u02bcs claim must be filed by 15 January.");
    expect(verifyQuote("The distributor's claim must be filed", policy)).toEqual(found(1));
    expect(verifyQuote("distributor`s claim", policy)).toEqual(found(1));
  });

  it("matches a word hyphenated across a page break", () => {
    const policy = policyOf("Biscuit packs are an exclu-", "sion under this scheme.");
    expect(verifyQuote("packs are an exclusion under this scheme", policy)).toEqual(found(1, 2));
  });

  it("matches a quote spanning a page break", () => {
    const policy = policyOf("claim arising from orders taken within", "the first 30 days of the scheme.");
    expect(verifyQuote("orders taken within the first 30 days", policy)).toEqual(found(1, 2));
  });

  it("matches a quote spanning a page break with a repeated header and footer between the pages", () => {
    expect(verifyQuote(EXCLUSION, threePagePolicy)).toEqual(found(1, 2));
  });

  it("fails when the header text is spliced into the quote", () => {
    const spliced =
      "end date, except Sunrise Biscuits - Scheme Circular for orders booked before it";
    expect(verifyQuote(spliced, threePagePolicy)).toEqual(missing);
  });

  it("ignores case and whitespace differences", () => {
    const policy = policyOf(`The Distributor   shall\nnot be PAID\tto claim.`);
    expect(verifyQuote("  the distributor shall not be paid to claim.  ", policy)).toEqual(found(1));
  });

  it("allows a truncated quote that is still an exact substring", () => {
    const policy = policyOf(SLAB_RULE);
    expect(verifyQuote("applies only after purchases of 50,000 rupees of eligible products", policy)).toEqual(found(1));
  });

  describe("near misses", () => {
    const policy = policyOf(SLAB_RULE);

    it("fails when one word is changed", () => {
      expect(verifyQuote(SLAB_RULE.replace("eligible", "excluded"), policy)).toEqual(missing);
    });

    it("fails when one digit is changed", () => {
      expect(verifyQuote(SLAB_RULE.replace("50,000", "60,000"), policy)).toEqual(missing);
    });

    it("fails when a word is inserted", () => {
      expect(verifyQuote(SLAB_RULE.replace("only after", "only ever after"), policy)).toEqual(missing);
    });

    it("fails when a word is dropped", () => {
      expect(verifyQuote(SLAB_RULE.replace("calendar ", ""), policy)).toEqual(missing);
    });

    it("fails when punctuation differs", () => {
      expect(verifyQuote(SLAB_RULE.replace("Retailer-wise", "Retailer wise"), policy)).toEqual(missing);
    });

    it("fails when the words are reordered", () => {
      expect(verifyQuote("only after purchases of 50,000 rupees applies discount", policy)).toEqual(missing);
    });
  });

  describe("quotes that only a fuzzy matcher would accept", () => {
    const policy = policyOf("Biscuit packs are excluded from cover under this scheme.");

    it("fails on a single-character typo", () => {
      expect(verifyQuote("Biscuit packs are exclvded from cover", policy)).toEqual(missing);
    });

    it("fails on a paraphrase with high word overlap", () => {
      expect(verifyQuote("Biscuit packs are not covered under this scheme", policy)).toEqual(missing);
    });

    it("fails on a quote whose words all appear in the policy but not contiguously", () => {
      expect(verifyQuote("Biscuit packs are excluded under this scheme", policy)).toEqual(missing);
    });
  });

  it("rejects an empty or invisible quote without searching", () => {
    const policy = policyOf("anything at all");
    const empty = { verified: false, reason: "empty_quote" };
    expect(verifyQuote("", policy)).toEqual(empty);
    expect(verifyQuote("  \n\t ", policy)).toEqual(empty);
    expect(verifyQuote("\u200b\u00ad", policy)).toEqual(empty);
  });

  it("reports no text layer without searching", () => {
    const scanned = { pages: [{ page: 1, text: "stray text that would match" }], hasTextLayer: false };
    expect(verifyQuote("stray text that would match", scanned)).toEqual({
      verified: false,
      reason: "no_text_layer",
    });
  });

  it("reports an empty quote ahead of a missing text layer", () => {
    expect(verifyQuote("", { pages: [], hasTextLayer: false })).toEqual({
      verified: false,
      reason: "empty_quote",
    });
  });

  it("is not found in an empty policy", () => {
    expect(verifyQuote("x", { pages: [], hasTextLayer: true })).toEqual(missing);
  });
});

describe("dropPageFurniture", () => {
  const text = (pages: ReturnType<typeof dropPageFurniture>) => pages.map((p) => p.text);

  it("drops a header and a numbered footer that repeat on most pages", () => {
    expect(text(dropPageFurniture(threePagePolicy.pages))).toEqual([
      "Section 4: Exclusions\n4.2 The distributor shall not claim any benefit on\ninvoices dated after the scheme end date, except",
      "for orders booked before it.\n4.3 Retailer-wise 2% discount applies only after purchases of 50,000\nrupees of eligible products in a calendar month.",
      "Section 5: Claims procedure",
    ]);
  });

  it("drops bare page numbers that differ on every page", () => {
    const pages = dropPageFurniture(policyOf("first body\n1", "2\nsecond body", "third body\n- 3").pages);
    expect(text(pages)).toEqual(["first body", "second body", "third body\n- 3"]);
  });

  it("leaves a repeated line alone when it is not at a page edge", () => {
    const page = (...words: string[]) => [...words.slice(0, 3), "Terms apply", ...words.slice(3)].join("\n");
    const pages = policyOf(
      page("alpha", "bravo", "charlie", "delta", "echo", "foxtrot"),
      page("golf", "hotel", "india", "juliet", "kilo", "lima"),
      page("mike", "november", "oscar", "papa", "quebec", "romeo"),
    ).pages;
    expect(text(dropPageFurniture(pages))).toEqual(pages.map((p) => p.text));
  });

  it("does not treat a line that repeats on only a minority of pages as furniture", () => {
    const pages = policyOf("Note\nbody a", "body b", "body c", "body d").pages;
    expect(text(dropPageFurniture(pages))[0]).toBe("Note\nbody a");
  });
});
