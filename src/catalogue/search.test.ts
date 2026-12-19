import { describe, expect, it } from "vitest";
import { cleanTerm, itemFilter, parsePage } from "./search";

describe("catalogue search", () => {
  it("removes characters that would change the filter", () => {
    expect(cleanTerm('a,b)c(d*e%f"g')).toBe("a b c d e f g");
    expect(cleanTerm("  Sunrise   Biscuit ")).toBe("Sunrise Biscuit");
    expect(cleanTerm(undefined)).toBe("");
    expect(cleanTerm("x".repeat(200))).toHaveLength(60);
  });
  it("matches code, name, and the brands whose name matched", () => {
    expect(itemFilter("glu", [])).toBe("code.ilike.*glu*,name.ilike.*glu*");
    expect(itemFilter("sun", ["b1", "b2"])).toBe("code.ilike.*sun*,name.ilike.*sun*,brand_id.in.(b1,b2)");
  });
  it("never yields a page below 1 or a non-integer", () => {
    expect(parsePage("3")).toBe(3);
    for (const bad of [undefined, "0", "-2", "1.5", "abc", "99999999"]) expect(parsePage(bad)).toBe(1);
  });
});
