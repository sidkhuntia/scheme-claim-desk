import { describe, expect, it } from "vitest";
import { evaluate, lineKey, type InvoiceLine } from "@/engine";
import { formatInr } from "@/lib/format";
import { retailers } from "@/sample/catalogue";
import { buildSample } from "@/sample/invoices";
import { confirmedSampleRules } from "@/sample/schemes";
import { explain, needsAttention } from "./explain";

const sample = buildSample();
const rules = confirmedSampleRules();
const all = [...sample.history, ...sample.daily];
const { results } = evaluate(all, rules);
const byKey = new Map(all.map((l) => [lineKey(l), l]));
const ruleOf = new Map(rules.map((r) => [r.versionId, r]));
const name = new Map(retailers.map((r) => [r.id, r.name]));

const text = (r: (typeof results)[number]) => {
  const line = byKey.get(r.lineKey) as InvoiceLine;
  return explain({ result: r, line, retailer: name.get(line.retailerId)!, rule: r.ruleVersionId ? ruleOf.get(r.ruleVersionId)! : null });
};

describe("explain", () => {
  it("says the daily-check example in the distributor's words", () => {
    const r = results.find((x) => x.lineKey.startsWith("INV-2291#"))!;
    expect(r.reason).toBe("wrong_slab");
    const s = text(r);
    expect(s).toContain("INV-2291 gives 3%");
    expect(s).toContain("Sharma Stores is at ₹61,5");
    expect(s).toContain("so the slab is 2%");
  });

  it("explains every result of the sample without leaving a hole", () => {
    for (const r of results) {
      const s = text(r);
      expect(s.length, `${r.reason}`).toBeGreaterThan(10);
      expect(s).not.toMatch(/undefined|NaN|null/);
    }
  });

  it("flags exactly the results with a discount to look at", () => {
    const flagged = results.filter(needsAttention);
    expect(flagged.length).toBeGreaterThan(0);
    for (const r of flagged) expect(["benefit_mismatch", "outside_window", "sku_not_covered"]).toContain(r.status);
    expect(results.filter((r) => !needsAttention(r)).every((r) => ["qualifies", "below_slab", "not_evaluated"].includes(r.status))).toBe(true);
  });
});

describe("formatInr", () => {
  it.each([
    [36197870, "₹3,61,978.70"],
    [6240000, "₹62,400"],
    [5, "₹0.05"],
    [0, "₹0"],
    [-1250, "-₹12.50"],
    [100000000, "₹10,00,000"],
  ])("%i is %s", (paise, text) => expect(formatInr(paise)).toBe(text));
});
