import { describe, expect, it } from "vitest";
import { percentOf, withinTolerance } from "./money";

describe("percentOf", () => {
  it("rounds half up to whole paise", () => {
    expect(percentOf(50, 100)).toBe(1); // 0.5
    expect(percentOf(49, 100)).toBe(0); // 0.49
    expect(percentOf(12_345, 250)).toBe(309); // 308.625
    expect(percentOf(12_340, 250)).toBe(309); // 308.5
  });

  it("is exact on whole amounts", () => {
    expect(percentOf(5_000_000, 200)).toBe(100_000);
    expect(percentOf(0, 500)).toBe(0);
  });
});

describe("withinTolerance", () => {
  it("allows a rupee either way and no more", () => {
    expect(withinTolerance(1000, 1100)).toBe(true);
    expect(withinTolerance(1100, 1000)).toBe(true);
    expect(withinTolerance(1000, 1101)).toBe(false);
  });
});
