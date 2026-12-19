import { describe, expect, it } from "vitest";
import { evaluate, lineKey } from "@/engine";
import { verifyQuote } from "@/lib/clause/verify";
import { formatInr } from "@/lib/format";
import { circulars, circularPages } from "./circulars";
import { buildSample } from "./invoices";
import { landingScenarios, sampleFacts } from "./landing";
import { confirmedSampleRules, sampleSchemes } from "./schemes";

const [before, monthEnd] = landingScenarios();

describe("the facts the public page states", () => {
  it("are the sample's own counts: 3,274 lines, 40 retailers, 60 items, 7 circular files", () => {
    expect(sampleFacts()).toEqual({ historyLines: 3274, retailers: 40, skus: 60, circularFiles: 7 });
  });
  it("the seven circular files all exist where the demo serves them", async () => {
    const { existsSync } = await import("node:fs");
    for (const c of circulars) expect(existsSync(`public/samples/circulars/${c.file}`), c.file).toBe(true);
  });
});

describe("the before-dispatch example (INV-2291)", () => {
  const sample = buildSample();
  const line = sample.daily.find((l) => l.voucherNo === "INV-2291")!;
  const result = evaluate([...sample.history, ...sample.daily], confirmedSampleRules()).results.find((r) => r.lineKey === lineKey(line))!;

  it("shows the engine's figures: ₹79.20 given, ₹52.80 allowed, +₹26.40", () => {
    expect(before.given).toBe("₹79.20");
    expect(before.allowed).toBe("₹52.80");
    expect(before.difference).toBe("+₹26.40");
    expect(before.raw).toMatchObject({ givenPaise: result.givenPaise, allowedPaise: result.expectedPaise, differencePaise: result.variancePaise });
  });

  it("uses the engine's monthly base, never an estimate", () => {
    expect(before.raw.monthBasePaise).toBe(result.detail!.monthBasePaise);
    expect(before.raw.monthBasePaise).not.toBe(6_240_000);
    expect(before.basis).toContain(formatInr(result.detail!.monthBasePaise!));
    expect(before.basis).not.toContain("62,400");
  });

  it("applies the 2% slab the circular states, and quotes it verbatim from the circular", () => {
    expect(before.raw.slabBp).toBe(200);
    const scheme = sampleSchemes.find((s) => s.schemeCode === "SUN-DEC-SLAB" && s.version === 2) ?? sampleSchemes.find((s) => s.schemeCode === "SUN-DEC-SLAB")!;
    const doc = { pages: circularPages(circulars.find((c) => c.id === scheme.circularId)!).map((text, i) => ({ page: i + 1, text })), hasTextLayer: true };
    expect(verifyQuote(before.quote, doc)).toMatchObject({ verified: true, page: before.page });
    expect(before.quote).toContain("2% on net value");
    expect(before.circularFile).toBe("sunrise-dec-slab.pdf");
  });
});

describe("the month-end example (INV-2288)", () => {
  it("is a line that matches, claimable in full", () => {
    expect(monthEnd.tone).toBe("ok");
    expect(monthEnd.raw.differencePaise).toBe(0);
    expect(monthEnd.raw.claimablePaise).toBe(monthEnd.raw.givenPaise);
    expect(monthEnd.voucherNo).toBe("INV-2288");
  });
});

describe("what the browser receives", () => {
  it("is small, plain data with no invoice lines in it", () => {
    const json = JSON.stringify(landingScenarios());
    expect(json.length).toBeLessThan(6000);
    expect(JSON.parse(json)).toEqual(landingScenarios());
  });
});
