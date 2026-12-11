import { describe, expect, it } from "vitest";
import { schemeRuleSchema, type Provenanced } from "@/engine";
import { verifyQuote } from "@/lib/clause/verify";
import { circulars, circularPages } from "./circulars";
import { sampleSchemes } from "./schemes";

const textOf = (circularId: string) => ({
  pages: circularPages(circulars.find((c) => c.id === circularId)!).map((text, i) => ({ page: i + 1, text })),
  hasTextLayer: true,
});

function provenanced(rule: object): [string, Provenanced<unknown>][] {
  return Object.entries(rule).filter(([, f]) => f && typeof f === "object" && "quote" in f) as [string, Provenanced<unknown>][];
}

describe("sample schemes", () => {
  const withRules = sampleSchemes.filter((s) => s.rule !== null);

  it("every rule passes the rule schema", () => {
    for (const s of withRules) expect(schemeRuleSchema.safeParse(s.rule).success, s.schemeCode).toBe(true);
  });

  it("every quote from the circular is found in it, on the page the rule names", () => {
    for (const s of withRules) {
      for (const [field, f] of provenanced(s.rule!)) {
        if (f.source === "user" && f.quote === "") continue;
        if (field === "validTo" && s.schemeCode === "SUN-OCT-12") continue; // quotes the revising circular
        const check = verifyQuote(f.quote, textOf(s.circularId));
        expect(check, `${s.schemeCode} ${field}`).toMatchObject({ verified: true, page: f.page });
      }
    }
  });

  it("the withdrawal quote is found in the revising circular", () => {
    const rule = sampleSchemes.find((s) => s.schemeCode === "SUN-OCT-12")!.rule!;
    expect(verifyQuote(rule.validTo.quote, textOf("sun-nov-14"))).toMatchObject({ verified: true });
  });

  it("a number in a verified field appears in its quote", () => {
    const sig = (n: number) => String(n).replace(/\.0+$/, "");
    for (const s of withRules) {
      const r = s.rule!;
      if (r.type === "flat_percent") expect(r.percentBp.quote).toContain(sig(r.percentBp.value / 100));
      if (r.type === "free_goods") expect(r.buyQty.quote).toContain(String(r.buyQty.value));
    }
  });

  it("every covered wording maps to at least one SKU of the scheme's brand", () => {
    for (const s of withRules) {
      expect(s.covered.length, s.schemeCode).toBeGreaterThan(0);
      for (const m of s.covered) expect(m.skuIds.length, `${s.schemeCode} ${m.circularText}`).toBeGreaterThan(0);
    }
  });

  it("the unsupported circular has no rule", () => {
    expect(sampleSchemes.find((s) => s.schemeCode === "NIR-FRZ-DISP")!.rule).toBeNull();
  });
});
