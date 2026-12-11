import { describe, expect, it } from "vitest";
import { datesIn, percentsIn, rupeesIn, valueAppearsInQuote as ok } from "./quotes";

describe("dates", () => {
  it("reads the ways an Indian circular writes a date", () => {
    expect(datesIn("1 December 2026 to 31 December 2026")).toEqual(["2026-12-01", "2026-12-31"]);
    expect(datesIn("by 15th Jan, 2027")).toEqual(["2027-01-15"]);
    expect(datesIn("December 5, 2026")).toEqual(["2026-12-05"]);
    expect(datesIn("05/12/2026 and 5-12-26")).toEqual(["2026-12-05", "2026-12-05"]);
    expect(datesIn("2026-12-05")).toEqual(["2026-12-05"]);
  });

  it("does not make up a year", () => {
    expect(datesIn("by 15 January")).toEqual([]);
  });
});

describe("amounts", () => {
  it("reads Indian grouping and lakh", () => {
    expect(rupeesIn("Rs 1,00,000 and above")).toContain(100000);
    expect(rupeesIn("Rs 50,000")).toContain(50000);
    expect(rupeesIn("above 1.5 lakh")).toContain(150000);
    expect(percentsIn("2.5% on net value and 4 per cent")).toEqual([2.5, 4]);
  });
});

describe("valueAppearsInQuote", () => {
  it("accepts a value the quote states and rejects one it does not", () => {
    expect(ok({ kind: "date", value: "2026-12-31" }, "1 December 2026 to 31 December 2026")).toBe(true);
    expect(ok({ kind: "date", value: "2026-12-30" }, "1 December 2026 to 31 December 2026")).toBe(false);
    expect(ok({ kind: "rupees", value: [50000, 100000] }, "Rs 50,000 and above 2% Rs 1,00,000 and above 3%")).toBe(true);
    expect(ok({ kind: "rupees", value: [60000] }, "Rs 50,000 and above")).toBe(false);
    expect(ok({ kind: "percent", value: [2, 3] }, "2% on net value 3% on net value")).toBe(true);
    expect(ok({ kind: "percent", value: [4] }, "2% on net value")).toBe(false);
  });

  it("does not accept 30 days as a date", () => {
    expect(ok({ kind: "date", value: "2027-01-30" }, "within 30 days of the scheme end")).toBe(false);
  });

  it("counts digits and number words", () => {
    expect(ok({ kind: "count", value: 10 }, "on every 10 packs, 1 pack free")).toBe(true);
    expect(ok({ kind: "count", value: 10 }, "on every ten packs")).toBe(true);
    expect(ok({ kind: "count", value: 12 }, "on every 10 packs")).toBe(false);
  });

  it("finds the GST basis only when the quote says it", () => {
    expect(ok({ kind: "basis", value: "pre_gst" }, "slab is on net value before GST")).toBe(true);
    expect(ok({ kind: "basis", value: "pre_gst" }, "Monthly net purchase (excluding GST)")).toBe(true);
    expect(ok({ kind: "basis", value: "post_gst" }, "invoice value including GST")).toBe(true);
    expect(ok({ kind: "basis", value: "pre_gst" }, "4% discount on invoice value")).toBe(false);
    expect(ok({ kind: "basis", value: "post_gst" }, "slab is on net value before GST")).toBe(false);
  });

  it("matches wording after normalising case and quotes", () => {
    expect(ok({ kind: "texts", value: ["glucose biscuit", "Marie Gold"] }, "Glucose Biscuit and Marie Gold, all pack sizes")).toBe(true);
    expect(ok({ kind: "text", value: "SUN-DEC-SLAB" }, "Scheme Code SUN-DEC-SLAB")).toBe(true);
    expect(ok({ kind: "text", value: "SUN-DEC-SLAB" }, "Scheme Code SUN-DEC")).toBe(false);
    expect(ok({ kind: "texts", value: [] }, "anything")).toBe(false);
  });

  it("rejects an empty quote for every kind", () => {
    expect(ok({ kind: "flag" }, "  ")).toBe(false);
    expect(ok({ kind: "count", value: 1 }, "")).toBe(false);
  });
});
