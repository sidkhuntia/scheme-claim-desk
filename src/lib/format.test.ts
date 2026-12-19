import { describe, expect, it } from "vitest";
import { formatCount, formatDate, formatInr, formatShortDate, formatSignedInr } from "./format";

describe("formatInr", () => {
  it("groups in the Indian way and drops zero paise", () => {
    expect(formatInr(36197870)).toBe("₹3,61,978.70");
    expect(formatInr(6240000)).toBe("₹62,400");
    expect(formatInr(0)).toBe("₹0");
  });
  it("shows paise and negative amounts", () => {
    expect(formatInr(7920)).toBe("₹79.20");
    expect(formatInr(-2640)).toBe("-₹26.40");
  });
});

describe("fixed decimals for table columns", () => {
  it("always shows two decimals so columns line up", () => {
    expect(formatInr(6240000, true)).toBe("₹62,400.00");
    expect(formatInr(0, true)).toBe("₹0.00");
    expect(formatInr(-2640, true)).toBe("-₹26.40");
    expect(formatSignedInr(0, true)).toBe("₹0.00");
    expect(formatSignedInr(2640, true)).toBe("+₹26.40");
  });
});

describe("formatSignedInr", () => {
  it("always shows the sign except for zero", () => {
    expect(formatSignedInr(2640)).toBe("+₹26.40");
    expect(formatSignedInr(-1000)).toBe("-₹10");
    expect(formatSignedInr(0)).toBe("₹0");
  });
});

describe("dates and counts", () => {
  it("formats an IST calendar date", () => {
    expect(formatDate("2026-12-28")).toBe("28 Dec 2026");
    expect(formatShortDate("2026-12-28")).toBe("28 Dec");
  });
  it("groups counts in the Indian way", () => {
    expect(formatCount(327400)).toBe("3,27,400");
  });
});
