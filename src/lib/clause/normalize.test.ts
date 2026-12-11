import { describe, expect, it } from "vitest";
import { dropWordHyphens, normalize, normalizeWithMap } from "./normalize";

describe("normalize", () => {
  it("expands ligatures", () => {
    expect(normalize("signi\ufb01cant bene\ufb01t, \ufb02oor, o\ufb03ce")).toBe(
      "significant benefit, floor, office",
    );
  });

  it("folds curly quotes and apostrophes to straight ones", () => {
    expect(normalize("\u201cInsured\u2019s\u201d \u2018hospital\u2019")).toBe(`"insured's" 'hospital'`);
  });

  it("folds other apostrophe and dash look-alikes", () => {
    expect(normalize("Retailer\u02bcs \u00b4old\u00b4 `new`")).toBe("retailer's 'old' 'new'");
    expect(normalize("slab 2\u201350 and 3\u201475 and 1\u221290 and 4\u201560")).toBe("slab 2-50 and 3-75 and 1-90 and 4-60");
  });

  it("strips soft hyphens and zero-width characters", () => {
    expect(normalize("hos\u00adpi\u200btal\ufeff")).toBe("hospital");
  });

  it("rejoins a word hyphenated across a line break", () => {
    expect(normalize("this exclu-\nsion applies")).toBe("this exclusion applies");
    expect(normalize("this exclu- \r\n  sion applies")).toBe("this exclusion applies");
  });

  it("keeps hyphenated compounds that sit on one line", () => {
    expect(normalize("a pre-existing, non-network, 30-day rule")).toBe("a pre-existing, non-network, 30-day rule");
    expect(normalize("covered - subject to")).toBe("covered - subject to");
    expect(normalize("clause 4-\n5")).toBe("clause 4- 5");
  });

  it("drops hyphens between two letters only", () => {
    expect(dropWordHyphens(normalizeWithMap("non-network, 30-day, 2- 3, a - b")).text).toBe(
      "nonnetwork, 30-day, 2- 3, a - b",
    );
  });

  it("collapses whitespace and lowercases", () => {
    expect(normalize("  The\tCOMPANY \n\n shall\u00a0not  ")).toBe("the company shall not");
  });

  it("composes combining marks", () => {
    expect(normalize("cafe\u0301")).toBe("caf\u00e9");
  });

  it("keeps the offset map aligned after dropping hyphens", () => {
    const raw = "pre-existing x";
    const dropped = dropWordHyphens(normalizeWithMap(raw));
    expect(dropped.text).toBe("preexisting x");
    expect(dropped.map).toHaveLength(dropped.text.length);
    expect(raw[dropped.map[dropped.text.indexOf("e", 3)]]).toBe("e");
    expect(dropped.map[dropped.text.indexOf("x")]).toBe(raw.indexOf("x"));
  });

  it("maps every output character back to its raw offset", () => {
    const raw = "ab \ufb01x\n  cd";
    const { text, map } = normalizeWithMap(raw);
    expect(text).toBe("ab fix cd");
    expect(map).toHaveLength(text.length);
    expect(raw[map[text.indexOf("c")]]).toBe("c");
    expect(map[text.indexOf("f")]).toBe(raw.indexOf("\ufb01"));
    expect(map[text.indexOf("i")]).toBe(raw.indexOf("\ufb01"));
  });
});
