import { describe, expect, it } from "vitest";
import { evaluate, lineKey, type ConfirmedRule, type InvoiceLine } from "@/engine";
import { buildSample } from "@/sample/invoices";
import { confirmedSampleRules, sampleSchemes } from "@/sample/schemes";
import { skuById, retailers } from "@/sample/catalogue";
import { formatInr } from "@/lib/format";
import { buildEvidence } from "./model";

const sample = buildSample();
const rules = confirmedSampleRules();
const { results } = evaluate([...sample.history, ...sample.daily], rules);
const byKey = new Map(results.map((r) => [r.lineKey, r]));
const ruleById = new Map(rules.map((r) => [r.versionId, r]));
const schemeOf = new Map(sampleSchemes.map((s) => [s.versionId, s]));

function evidenceFor(voucher: string) {
  const line = sample.daily.find((l) => l.voucherNo === voucher) as InvoiceLine;
  const result = byKey.get(lineKey(line))!;
  const cr: ConfirmedRule | undefined = result.ruleVersionId ? ruleById.get(result.ruleVersionId) : undefined;
  const scheme = result.ruleVersionId ? schemeOf.get(result.ruleVersionId) : undefined;
  return buildEvidence({
    result,
    line,
    retailer: retailers.find((r) => r.id === line.retailerId)!.name,
    item: skuById.get(line.skuId)!.name,
    version: cr && scheme ? { id: cr.versionId, schemeCode: scheme.schemeCode, version: scheme.version, rule: cr.rule } : null,
  });
}

describe("evidence for the sample daily invoices", () => {
  it("INV-2291: ₹79.20 given, ₹52.80 allowed, ₹26.40 excess, ₹52.80 claimable, 2% of ₹2,640.00", () => {
    const e = evidenceFor("INV-2291");
    expect(e.status).toBe("benefit_mismatch");
    expect(e.givenPaise).toBe(7920);
    expect(e.allowedPaise).toBe(5280);
    expect(e.differencePaise).toBe(2640);
    expect(e.claimablePaise).toBe(5280);
    expect(e.formula.find((f) => f.label === "Allowed")?.value).toBe("2% of ₹2,640 = ₹52.80");
    expect(e.reason).toContain("slab is 2%");
  });

  it("INV-2291: the monthly slab basis is the engine's own figure, not a typed estimate", () => {
    const line = sample.daily.find((l) => l.voucherNo === "INV-2291")!;
    const engineBase = byKey.get(lineKey(line))!.detail!.monthBasePaise!;
    const e = evidenceFor("INV-2291");
    expect(e.formula[0]).toEqual({ label: "Retailer's purchases this month", value: formatInr(engineBase) });
    expect(engineBase).toBeGreaterThanOrEqual(5_000_000);
    expect(engineBase).toBeLessThan(10_000_000);
  });

  it("INV-2291 carries its quotation, page, scheme version and a link to the source", () => {
    const e = evidenceFor("INV-2291");
    expect(e.quote?.text).toContain("Rs 50,000 and above 2% on net value");
    expect(e.quote?.page).toBe(1);
    expect(e.scheme?.code).toBe("SUN-DEC-SLAB");
    expect(e.sourceHref).toBe(`/schemes/${e.scheme!.versionId}#quote-slabs`);
    expect(e.unavailable).toEqual([]);
  });

  it("matching: INV-2289 qualifies with nothing missing", () => {
    const e = evidenceFor("INV-2289");
    expect(e.tone).toBe("ok");
    expect(e.differencePaise).toBe(0);
    expect(e.reason).toMatch(/^Matches /);
  });

  it("under-given: INV-2290 is owed to the retailer and claims nothing", () => {
    const e = evidenceFor("INV-2290");
    expect(e.givenPaise).toBe(0);
    expect(e.allowedPaise).toBe(15360);
    expect(e.differencePaise).toBe(-15360);
    expect(e.claimablePaise).toBe(0);
    expect(e.reason).toContain("too little");
  });

  it("expired rule: INV-2292 is outside the scheme dates and quotes the dates", () => {
    const e = evidenceFor("INV-2292");
    expect(e.status).toBe("outside_window");
    expect(e.quote?.text).toContain("27 December 2026");
    expect(e.formula).not.toEqual([]);
  });

  it("excluded item: INV-2293 quotes the exclusion", () => {
    const e = evidenceFor("INV-2293");
    expect(e.status).toBe("sku_not_covered");
    expect(e.quote?.text).toContain("excluding 50 g packs");
    expect(e.reason).toContain("excluded");
  });
});

describe("evidence edge cases", () => {
  const line = { voucherNo: "INV-1", lineNo: 1, date: "2026-12-05", quantity: 1, freeQuantity: 0, ratePaise: 100_00, grossPaise: 100_00, gstPaise: 0, discountGivenPaise: 0 };
  const base = { expectedPaise: 0, givenPaise: 0, variancePaise: 0, claimablePaise: 0, detail: undefined };

  it("below the slab: no discount is due and the lowest slab is explained", () => {
    const rule = rules.find((r) => r.rule.type === "slab_monthly_value")!;
    const e = buildEvidence({
      result: { ...base, ruleVersionId: rule.versionId, status: "below_slab", reason: "below_lowest_slab", clause: rule.rule.type === "slab_monthly_value" ? { field: "slabs", quote: rule.rule.slabs.quote, page: 1, source: "verified" } : null, detail: { monthBasePaise: 1_000_00, slabBp: null, givenBp: 0 } },
      line,
      retailer: "R",
      item: "I",
      version: { id: rule.versionId, schemeCode: "X", version: 1, rule: rule.rule },
    });
    expect(e.allowedPaise).toBe(0);
    expect(e.formula.find((f) => f.label === "Slab reached")?.value).toBe("Below the lowest slab");
    expect(e.reason).toMatch(/below the lowest slab/);
  });

  it("missing evidence is stated, not hidden", () => {
    const e = buildEvidence({
      result: { ...base, ruleVersionId: "gone", status: "benefit_mismatch", reason: "over_given", clause: null, givenPaise: 500, variancePaise: 500 },
      line,
      retailer: "R",
      item: "I",
      version: null,
    });
    expect(e.unavailable.length).toBe(2);
    expect(e.quote).toBeNull();
    expect(e.sourceHref).toBeNull();
    expect(e.formula).toEqual([]);
  });

  it("a line that matched no scheme says so", () => {
    const e = buildEvidence({ result: { ...base, ruleVersionId: null, status: "not_evaluated", reason: "no_applicable_rule", clause: null }, line, retailer: "R", item: "I", version: null });
    expect(e.unavailable[0]).toMatch(/No scheme was applied/);
  });
});

import { buildClaimLineEvidence } from "./model";

describe("evidence for a line of a claim", () => {
  const voucher = "INV-2288";
  const line = sample.daily.find((l) => l.voucherNo === voucher) as InvoiceLine;
  const result = byKey.get(lineKey(line))!;
  const cr = ruleById.get(result.ruleVersionId!)!;
  const scheme = schemeOf.get(result.ruleVersionId!)!;
  const version = { id: cr.versionId, schemeCode: scheme.schemeCode, version: scheme.version, rule: cr.rule };
  const base = {
    claimLine: { amountPaise: result.claimablePaise, clause: result.clause },
    line,
    retailer: retailers.find((r) => r.id === line.retailerId)!.name,
    item: skuById.get(line.skuId)!.name,
    version,
  };

  it("shows the calculation when the latest check rests on the claim's version", () => {
    const e = buildClaimLineEvidence({ ...base, latest: result });
    expect(e.formula.length).toBeGreaterThan(0);
    expect(e.unavailable).toEqual([]);
    expect(e.claimablePaise).toBe(result.claimablePaise);
  });

  it("states that the calculation is unavailable when the line is not in the latest check, and keeps the claim's own amount and wording", () => {
    const e = buildClaimLineEvidence({ ...base, latest: null });
    expect(e.formula).toEqual([]);
    expect(e.unavailable.join(" ")).toContain("not in the latest check");
    expect(e.claimablePaise).toBe(result.claimablePaise);
    expect(e.quote?.text).toBe(result.clause?.quote);
    expect(e.scheme?.versionId).toBe(version.id);
  });

  it("never shows figures from a different scheme version", () => {
    const other = { ...result, ruleVersionId: "some-newer-version", expectedPaise: 999_999 };
    const e = buildClaimLineEvidence({ ...base, latest: other });
    expect(e.allowedPaise).toBe(result.claimablePaise);
    expect(e.allowedPaise).not.toBe(999_999);
    expect(e.unavailable.join(" ")).toContain("different version");
  });

  it("says so when the claim's version cannot be read or no quotation was stored", () => {
    const e = buildClaimLineEvidence({ ...base, version: null, claimLine: { amountPaise: 100, clause: null }, latest: null });
    expect(e.scheme).toBeNull();
    expect(e.sourceHref).toBeNull();
    expect(e.unavailable.join(" ")).toContain("could not be read");
    expect(e.unavailable.join(" ")).toContain("No quotation");
  });
});
