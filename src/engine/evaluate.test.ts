import { describe, expect, it } from "vitest";
import { evaluate } from "./evaluate";
import { flatRule, freeRule, line, slabRule } from "./testing";

const only = (lines: Parameters<typeof evaluate>[0], rules: Parameters<typeof evaluate>[1]) =>
  evaluate(lines, rules).results;

describe("scheme window", () => {
  const rule = flatRule();
  const gross = 1_000_00;
  const given = 50_00; // 5% of 1,000.00

  it("treats the first and last day as inside", () => {
    for (const date of ["2026-12-01", "2026-12-31"]) {
      const [r] = only([line({ date, grossPaise: gross, discountGivenPaise: given })], [rule]);
      expect(r.status).toBe("qualifies");
    }
  });

  it("flags a discount given the day after the scheme ended, with the end-date clause", () => {
    const [r] = only([line({ date: "2027-01-01", grossPaise: gross, discountGivenPaise: given })], [rule]);
    expect(r).toMatchObject({
      status: "outside_window",
      reason: "after_end",
      expectedPaise: 0,
      givenPaise: given,
      variancePaise: given,
      claimablePaise: 0,
      clause: { field: "validTo", quote: "valid till 31 December 2026" },
    });
  });

  it("flags a discount given the day before the scheme started", () => {
    const [r] = only([line({ date: "2026-11-30", discountGivenPaise: given })], [rule]);
    expect(r).toMatchObject({ status: "outside_window", reason: "before_start" });
    expect(r.clause?.field).toBe("validFrom");
  });

  it("does not evaluate an out-of-window line that was given nothing", () => {
    const [r] = only([line({ date: "2027-01-01" })], [rule]);
    expect(r).toMatchObject({ status: "not_evaluated", reason: "no_applicable_rule", clause: null });
  });
});

describe("covered and excluded SKUs", () => {
  it("flags a discount on a SKU the scheme does not cover", () => {
    const [r] = only([line({ skuId: "s9", discountGivenPaise: 50_00 })], [flatRule()]);
    expect(r).toMatchObject({ status: "sku_not_covered", reason: "sku_not_in_scheme", claimablePaise: 0 });
    expect(r.clause?.field).toBe("coveredSkus");
  });

  it("flags a discount on an excluded pack size", () => {
    const rule = flatRule({ excludedSkuIds: ["s2"] });
    const [r] = only([line({ skuId: "s2", discountGivenPaise: 50_00 })], [rule]);
    expect(r).toMatchObject({ status: "sku_not_covered", reason: "sku_excluded" });
  });

  it("names the exclusion whichever rule of the brand comes first by id", () => {
    const plain = flatRule({ versionId: "a-first", coveredSkuIds: ["s1"] });
    const excluding = flatRule({ versionId: "z-last", coveredSkuIds: ["s1"], excludedSkuIds: ["s2"] });
    for (const rules of [[plain, excluding], [excluding, plain]]) {
      const [r] = only([line({ skuId: "s2", discountGivenPaise: 50_00 })], rules);
      expect(r).toMatchObject({ status: "sku_not_covered", reason: "sku_excluded" });
    }
  });

  it("uses the excluded clause quote when the rule has one", () => {
    const base = flatRule({ excludedSkuIds: ["s2"] });
    const rule = { ...base, rule: { ...base.rule, excludedSkus: { value: ["50 g"], quote: "excluding 50 g packs", page: 2, source: "verified" as const } } };
    const [r] = only([line({ skuId: "s2", discountGivenPaise: 1 })], [rule]);
    expect(r.clause).toMatchObject({ field: "excludedSkus", quote: "excluding 50 g packs", page: 2 });
  });
});

describe("flat percent", () => {
  it("qualifies when the discount matches and claims what was given", () => {
    const [r] = only([line({ grossPaise: 1_000_00, discountGivenPaise: 50_00 })], [flatRule()]);
    expect(r).toMatchObject({ status: "qualifies", expectedPaise: 50_00, claimablePaise: 50_00, variancePaise: 0 });
  });

  it("flags an over-given discount and claims only the entitled part", () => {
    const [r] = only([line({ grossPaise: 1_000_00, discountGivenPaise: 80_00 })], [flatRule()]);
    expect(r).toMatchObject({ status: "benefit_mismatch", reason: "over_given", variancePaise: 30_00, claimablePaise: 50_00 });
  });

  it("flags an under-given discount and claims what was given", () => {
    const [r] = only([line({ grossPaise: 1_000_00, discountGivenPaise: 20_00 })], [flatRule()]);
    expect(r).toMatchObject({ status: "benefit_mismatch", reason: "under_given", variancePaise: -30_00, claimablePaise: 20_00 });
  });

  it("accepts a difference inside the rounding tolerance", () => {
    const [r] = only([line({ grossPaise: 1_000_00, discountGivenPaise: 50_00 + 100 })], [flatRule()]);
    expect(r.status).toBe("qualifies");
  });

  it("includes GST in the base when the rule says post_gst", () => {
    const base = flatRule();
    const rule = { ...base, rule: { ...base.rule, valueBasis: { value: "post_gst" as const, quote: "on invoice value including GST", page: 1, source: "verified" as const } } };
    const [r] = only([line({ grossPaise: 1_000_00, gstPaise: 180_00, discountGivenPaise: 59_00 })], [rule]);
    expect(r).toMatchObject({ status: "qualifies", expectedPaise: 59_00 });
  });
});

describe("monthly slab", () => {
  const fifty = 5_000_000;
  const retailerLines = (totalPaise: number, discountBp: number, extra: Partial<Parameters<typeof line>[0]> = {}) =>
    line({ grossPaise: totalPaise, discountGivenPaise: Math.round((totalPaise * discountBp) / 10000), ...extra });

  it("gives the lowest slab at exactly its minimum", () => {
    const [r] = only([retailerLines(fifty, 200)], [slabRule()]);
    expect(r).toMatchObject({ status: "qualifies", detail: { slabBp: 200, monthBasePaise: fifty } });
  });

  it("is below the slab one paisa short, and nothing given means no problem", () => {
    const [r] = only([line({ grossPaise: fifty - 1 })], [slabRule()]);
    expect(r).toMatchObject({ status: "below_slab", reason: "below_lowest_slab", expectedPaise: 0, claimablePaise: 0 });
    expect(r.detail?.slabBp).toBeNull();
  });

  it("flags a discount given to a retailer below the lowest slab", () => {
    const [r] = only([retailerLines(fifty - 1, 200)], [slabRule()]);
    expect(r).toMatchObject({ status: "benefit_mismatch", reason: "given_below_slab", claimablePaise: 0 });
  });

  it("adds up several invoices of the month to pick the slab", () => {
    const lines = [30, 31, 32].map((n) => line({ voucherNo: `A-${n}`, date: `2026-12-${n - 20}`, grossPaise: 2_000_000, discountGivenPaise: 40_000 }));
    const results = only(lines, [slabRule()]);
    expect(results.map((r) => r.status)).toEqual(["qualifies", "qualifies", "qualifies"]);
    expect(results[0].detail).toMatchObject({ monthBasePaise: 6_000_000, slabBp: 200 });
  });

  it("names the wrong slab when 3% was given but the month total earns 2%", () => {
    const r = only([retailerLines(6_240_000, 300)], [slabRule()])[0];
    expect(r).toMatchObject({
      status: "benefit_mismatch",
      reason: "wrong_slab",
      detail: { slabBp: 200, monthBasePaise: 6_240_000, givenBp: 300 },
      expectedPaise: 124_800,
      givenPaise: 187_200,
      claimablePaise: 124_800,
    });
    expect(r.clause?.field).toBe("slabs");
  });

  it("keeps retailers and months apart", () => {
    const lines = [
      line({ retailerId: "r1", date: "2026-12-05", grossPaise: 3_000_000 }),
      line({ retailerId: "r2", date: "2026-12-06", grossPaise: 3_000_000 }),
    ];
    const { results, retailerMonths } = evaluate(lines, [slabRule()]);
    expect(results.every((r) => r.status === "below_slab")).toBe(true);
    expect(retailerMonths).toHaveLength(2);
  });

  it("ignores uncovered SKUs and lines outside the window when adding up", () => {
    const lines = [
      line({ grossPaise: 3_000_000 }),
      line({ skuId: "s9", grossPaise: 3_000_000 }),
      line({ date: "2027-01-02", grossPaise: 3_000_000 }),
    ];
    expect(only(lines, [slabRule()])[0].detail?.monthBasePaise).toBe(3_000_000);
  });

  it("summarises each retailer-month", () => {
    const lines = [line({ grossPaise: 6_000_000, discountGivenPaise: 120_000 })];
    expect(evaluate(lines, [slabRule()]).retailerMonths).toEqual([
      { ruleVersionId: "v-slab", retailerId: "r1", month: "2026-12", basePaise: 6_000_000, slabBp: 200, expectedPaise: 120_000, givenPaise: 120_000 },
    ]);
  });
});

describe("free goods", () => {
  it("expects one free unit per ten bought, by line", () => {
    const [r] = only([line({ quantity: 25, freeQuantity: 2, ratePaise: 100_00, grossPaise: 2_500_00 })], [freeRule()]);
    expect(r).toMatchObject({ status: "qualifies", expectedPaise: 200_00, claimablePaise: 200_00, detail: { expectedUnits: 2, givenUnits: 2 } });
  });

  it("flags free goods over the rule, valued at the line rate", () => {
    const [r] = only([line({ quantity: 20, freeQuantity: 4, ratePaise: 50_00, grossPaise: 1_000_00 })], [freeRule()]);
    expect(r).toMatchObject({ status: "benefit_mismatch", reason: "over_given", variancePaise: 100_00, claimablePaise: 100_00 });
  });

  it("flags free goods short of the rule", () => {
    const [r] = only([line({ quantity: 30, freeQuantity: 1, ratePaise: 50_00, grossPaise: 1_500_00 })], [freeRule()]);
    expect(r).toMatchObject({ status: "benefit_mismatch", reason: "under_given", variancePaise: -100_00, claimablePaise: 50_00 });
  });

  it("is below the buy quantity at nine, and free goods there are an over-give", () => {
    expect(only([line({ quantity: 9 })], [freeRule()])[0]).toMatchObject({ status: "below_slab", reason: "below_buy_qty" });
    expect(only([line({ quantity: 9, freeQuantity: 1 })], [freeRule()])[0]).toMatchObject({ status: "benefit_mismatch", reason: "over_given", claimablePaise: 0 });
  });

  it("does not evaluate a rule whose free SKU is a different product", () => {
    const rule = freeRule({ freeSkuId: "s2" });
    expect(only([line({ quantity: 10, freeQuantity: 1 })], [rule])[0]).toMatchObject({ status: "not_evaluated", reason: "free_sku_differs" });
  });
});

describe("rules that cannot decide a line", () => {
  it("does not evaluate a brand with no confirmed rule", () => {
    expect(only([line({ brandId: "other" })], [flatRule()])[0]).toMatchObject({ status: "not_evaluated", reason: "no_rule", ruleVersionId: null });
  });

  it("does not evaluate a line that two schemes both cover", () => {
    const second = flatRule({ versionId: "v-flat-2" });
    const results = only([line({ discountGivenPaise: 50_00 })], [flatRule(), second]);
    expect(results[0]).toMatchObject({ status: "not_evaluated", reason: "overlapping_schemes" });
  });

  it("lets a revised scheme take over once the old one has ended", () => {
    const old = flatRule({ versionId: "v-old" });
    const revised = flatRule({ versionId: "v-new", rule: { ...flatRule().rule, validFrom: { ...flatRule().rule.validFrom, value: "2027-01-01" }, validTo: { ...flatRule().rule.validTo, value: "2027-01-31" } } });
    const results = only([line({ date: "2026-12-20", discountGivenPaise: 50_00 }), line({ date: "2027-01-05", discountGivenPaise: 50_00 })], [old, revised]);
    expect(results.map((r) => [r.ruleVersionId, r.status])).toEqual([["v-old", "qualifies"], ["v-new", "qualifies"]]);
  });
});
