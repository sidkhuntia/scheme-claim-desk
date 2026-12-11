import { describe, expect, it } from "vitest";
import { buildClaims } from "./claims";
import { evaluate } from "./evaluate";
import { flatRule, freeRule, line, slabRule } from "./testing";
import { lineKey, type InvoiceLine } from "./types";

// mulberry32: a small seeded generator, so a failing case can be replayed.
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomLines(seed: number, count: number): InvoiceLine[] {
  const rnd = random(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  return Array.from({ length: count }, (_, i) => {
    const quantity = 1 + Math.floor(rnd() * 60);
    const ratePaise = 10_00 + Math.floor(rnd() * 90_00);
    const grossPaise = quantity * ratePaise;
    return line({
      voucherNo: `V-${seed}-${i}`,
      lineNo: 1 + (i % 3),
      date: pick(["2026-11-30", "2026-12-01", "2026-12-15", "2026-12-31", "2027-01-01"]),
      retailerId: pick(["r1", "r2", "r3", "r4"]),
      skuId: pick(["s1", "s2", "s9"]),
      brandId: pick(["b1", "b1", "b2", "b3"]),
      quantity,
      freeQuantity: rnd() < 0.3 ? Math.floor(rnd() * 5) : 0,
      ratePaise,
      grossPaise,
      discountGivenPaise: rnd() < 0.7 ? Math.floor(grossPaise * rnd() * 0.06) : 0,
    });
  });
}

const rulesets = [
  [slabRule()],
  [flatRule()],
  [freeRule()],
  [slabRule({ brandId: "b1" }), flatRule({ brandId: "b2" }), freeRule({ brandId: "b3" })],
];

describe("buildClaims", () => {
  it("groups claimable lines by rule version and month", () => {
    const lines = [
      line({ date: "2026-12-05", grossPaise: 1_000_00, discountGivenPaise: 50_00 }),
      line({ date: "2026-12-06", grossPaise: 2_000_00, discountGivenPaise: 100_00 }),
    ];
    const { results } = evaluate(lines, [flatRule()]);
    const claims = buildClaims(results, lines);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ ruleVersionId: "v-flat", month: "2026-12", totalPaise: 150_00 });
    expect(claims[0].lines.map((l) => l.amountPaise)).toEqual([50_00, 100_00]);
  });

  it("leaves out lines that are not claimable", () => {
    const lines = [
      line({ date: "2027-01-01", discountGivenPaise: 50_00 }),
      line({ skuId: "s9", discountGivenPaise: 50_00 }),
      line({ grossPaise: 1_000_00, discountGivenPaise: 0 }),
    ];
    expect(buildClaims(evaluate(lines, [flatRule()]).results, lines)).toEqual([]);
  });

  it("skips lines that an earlier claim already holds", () => {
    const lines = [
      line({ grossPaise: 1_000_00, discountGivenPaise: 50_00 }),
      line({ grossPaise: 1_000_00, discountGivenPaise: 50_00 }),
    ];
    const { results } = evaluate(lines, [flatRule()]);
    const claims = buildClaims(results, lines, new Set([lineKey(lines[0])]));
    expect(claims[0].lines.map((l) => l.lineKey)).toEqual([lineKey(lines[1])]);
    expect(claims[0].totalPaise).toBe(50_00);
  });

  it("counts a result passed twice once", () => {
    const lines = [line({ grossPaise: 1_000_00, discountGivenPaise: 50_00 })];
    const { results } = evaluate(lines, [flatRule()]);
    expect(buildClaims([...results, ...results], lines)[0].totalPaise).toBe(50_00);
  });

  it("carries the clause and quote with every claimed amount", () => {
    const lines = [line({ grossPaise: 1_000_00, discountGivenPaise: 50_00 })];
    const [claim] = buildClaims(evaluate(lines, [flatRule()]).results, lines);
    expect(claim.lines[0].clause).toMatchObject({ field: "percentBp", quote: "flat 5% off" });
  });
});

describe("properties over random invoices", () => {
  for (const [n, rules] of rulesets.entries()) {
    it(`holds for ruleset ${n}`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const lines = randomLines(seed, 60);
        const { results } = evaluate(lines, rules);
        const claims = buildClaims(results, lines);

        const claimed = claims.flatMap((c) => c.lines.map((l) => l.lineKey));
        expect(new Set(claimed).size).toBe(claimed.length);
        for (const c of claims) {
          expect(c.totalPaise).toBe(c.lines.reduce((sum, l) => sum + l.amountPaise, 0));
          expect(c.lines.every((l) => l.amountPaise > 0)).toBe(true);
        }

        const claimable = results.reduce((sum, r) => sum + (r.ruleVersionId ? r.claimablePaise : 0), 0);
        expect(claims.reduce((sum, c) => sum + c.totalPaise, 0)).toBe(claimable);

        for (const r of results) {
          expect(r.claimablePaise).toBeLessThanOrEqual(Math.max(r.givenPaise, 0));
          expect(r.claimablePaise).toBeLessThanOrEqual(Math.max(r.expectedPaise, 0));
          expect(r.variancePaise).toBe(r.givenPaise - r.expectedPaise);
        }
      }
    });

    it(`gives the same answer for any line order, ruleset ${n}`, () => {
      const lines = randomLines(99, 80);
      const rnd = random(7);
      const shuffled = [...lines];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const a = new Map(evaluate(lines, rules).results.map((r) => [r.lineKey, r]));
      for (const r of evaluate(shuffled, rules).results) expect(a.get(r.lineKey)).toEqual(r);
    });
  }
});
