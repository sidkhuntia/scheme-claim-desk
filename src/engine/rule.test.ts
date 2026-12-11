import { describe, expect, it } from "vitest";
import { schemeRuleSchema } from "./rule";
import { flatRule, freeRule, quoted, slabRule } from "./testing";

describe("schemeRuleSchema", () => {
  it("accepts one rule of each supported type", () => {
    for (const { rule } of [slabRule(), flatRule(), freeRule()]) {
      expect(schemeRuleSchema.safeParse(rule).success).toBe(true);
    }
  });

  it("rejects an unsupported type", () => {
    const display = { ...flatRule().rule, type: "display" };
    expect(schemeRuleSchema.safeParse(display).success).toBe(false);
  });

  it("rejects a window that ends before it starts", () => {
    const rule = { ...flatRule().rule, validTo: quoted("2026-11-30") };
    expect(schemeRuleSchema.safeParse(rule).success).toBe(false);
  });

  it("rejects a claim deadline before the scheme ends", () => {
    const rule = { ...flatRule().rule, claimDeadline: quoted("2026-12-15") };
    expect(schemeRuleSchema.safeParse(rule).success).toBe(false);
  });

  it("rejects slabs out of order or with a falling rate", () => {
    const slabs = (list: { minPaise: number; percentBp: number }[]) => ({ ...slabRule().rule, slabs: quoted(list) });
    const ok = [
      { minPaise: 100, percentBp: 200 },
      { minPaise: 200, percentBp: 300 },
    ];
    expect(schemeRuleSchema.safeParse(slabs(ok)).success).toBe(true);
    expect(schemeRuleSchema.safeParse(slabs([...ok].reverse())).success).toBe(false);
    expect(schemeRuleSchema.safeParse(slabs([ok[0], { minPaise: 200, percentBp: 100 }])).success).toBe(false);
  });

  it("rejects a percentage that is not whole basis points or exceeds 100%", () => {
    expect(schemeRuleSchema.safeParse({ ...flatRule().rule, percentBp: quoted(2.5) }).success).toBe(false);
    expect(schemeRuleSchema.safeParse({ ...flatRule().rule, percentBp: quoted(10001) }).success).toBe(false);
  });

  it("rejects a date that is not on the calendar", () => {
    expect(schemeRuleSchema.safeParse({ ...flatRule().rule, validTo: quoted("2026-02-30") }).success).toBe(false);
  });
});
