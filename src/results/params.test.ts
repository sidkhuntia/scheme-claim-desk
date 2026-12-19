import { describe, expect, it } from "vitest";
import { cleanSearch, effectiveStatuses, hasFilters, parseResultsParams, resultsHref } from "./params";

const ID = "5cb7c416-ba95-4665-9ef7-7e45b7d710e0";

describe("parseResultsParams", () => {
  it("defaults to the needs attention tab, page one and no filters", () => {
    expect(parseResultsParams({})).toEqual({ view: "attention", q: "", brand: null, scheme: null, status: null, page: 1, evidence: null });
  });

  it("accepts valid values", () => {
    const p = parseResultsParams({ view: "all", q: "sharma", brand: ID, scheme: ID, status: "qualifies", page: "3", evidence: ID });
    expect(p).toEqual({ view: "all", q: "sharma", brand: ID, scheme: ID, status: "qualifies", page: 3, evidence: ID });
  });

  it("falls back safely on invalid values", () => {
    const p = parseResultsParams({ view: "nope", brand: "not-a-uuid", scheme: "1' or 1=1", status: "hacked", page: "-4", evidence: "../etc" });
    expect(p).toEqual({ view: "attention", q: "", brand: null, scheme: null, status: null, page: 1, evidence: null });
    expect(parseResultsParams({ page: "abc" }).page).toBe(1);
    expect(parseResultsParams({ page: "1.5" }).page).toBe(1);
    expect(parseResultsParams({ page: "99999999999" }).page).toBe(1);
  });

  it("takes the first of a repeated parameter", () => {
    expect(parseResultsParams({ view: ["matches", "all"] }).view).toBe("matches");
  });

  it("keeps old ?show links working", () => {
    expect(parseResultsParams({ show: "all" }).view).toBe("all");
    expect(parseResultsParams({ show: "qualifies" })).toMatchObject({ view: "all", status: "qualifies" });
    expect(parseResultsParams({ show: "bogus" }).view).toBe("attention");
  });
});

describe("cleanSearch", () => {
  it("removes characters that could reshape a filter", () => {
    expect(cleanSearch("a,b)(c*d%e\\f\"g'h")).toBe("a b c d e f g h");
  });
  it("trims, collapses spaces and bounds the length", () => {
    expect(cleanSearch("  Sharma   Stores  ")).toBe("Sharma Stores");
    expect(cleanSearch("x".repeat(500)).length).toBe(60);
  });
});

describe("effectiveStatuses", () => {
  it("is the tab's statuses without a status filter", () => {
    expect(effectiveStatuses({ view: "matches", status: null })).toEqual(["qualifies"]);
  });
  it("narrows to the chosen status when it is in the tab", () => {
    expect(effectiveStatuses({ view: "attention", status: "outside_window" })).toEqual(["outside_window"]);
  });
  it("is empty when the status is outside the tab", () => {
    expect(effectiveStatuses({ view: "matches", status: "outside_window" })).toEqual([]);
  });
});

describe("resultsHref", () => {
  const base = parseResultsParams({});
  it("omits defaults", () => {
    expect(resultsHref(base)).toBe("/results");
  });
  it("keeps filters, page and selection, and lets a change reset the page", () => {
    const p = parseResultsParams({ view: "all", q: "sharma", page: "4", evidence: ID });
    expect(resultsHref(p)).toBe(`/results?view=all&q=sharma&page=4&evidence=${ID}`);
    expect(resultsHref(p, { evidence: null })).toBe("/results?view=all&q=sharma&page=4");
    expect(resultsHref(p, { q: "patil", page: 1, evidence: null })).toBe("/results?view=all&q=patil");
  });
  it("reports whether any filter is active", () => {
    expect(hasFilters(base)).toBe(false);
    expect(hasFilters(parseResultsParams({ q: "x" }))).toBe(true);
  });
});
