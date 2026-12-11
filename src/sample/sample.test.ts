import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildClaims, evaluate, lineKey } from "@/engine";
import { skuById } from "./catalogue";
import { buildGolden } from "./golden";
import { buildSample, HISTORY_END, HISTORY_START } from "./invoices";
import { itemMasterCsv, layoutACsv, layoutBXlsx } from "./registers";
import { confirmedSampleRules } from "./schemes";

const sample = buildSample();
const rules = confirmedSampleRules();
const all = [...sample.history, ...sample.daily];
const results = new Map(evaluate(all, rules).results.map((r) => [r.lineKey, r]));

describe("sample invoices", () => {
  it("is the same every time", () => {
    expect(buildSample()).toEqual(sample);
  });

  it("has about 3,000 lines across 40 retailers and three months", () => {
    expect(sample.history.length).toBeGreaterThan(2800);
    expect(sample.history.length).toBeLessThan(3600);
    expect(new Set(sample.history.map((l) => l.retailerId)).size).toBe(40);
    const dates = sample.history.map((l) => l.date).sort();
    expect(dates[0] >= HISTORY_START && dates.at(-1)! <= HISTORY_END).toBe(true);
  });

  it("has unique voucher and line numbers, ending at INV-2287 with the daily check after it", () => {
    const keys = all.map(lineKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(sample.history.at(-1)!.voucherNo).toBe("INV-2287");
    expect(sample.daily.map((l) => l.voucherNo)).toContain("INV-2291");
  });

  it("keeps money as whole paise, and every line points at a real SKU of its brand", () => {
    for (const l of all) {
      for (const n of [l.ratePaise, l.grossPaise, l.gstPaise, l.discountGivenPaise]) expect(Number.isInteger(n)).toBe(true);
      expect(skuById.get(l.skuId)!.brandId).toBe(l.brandId);
      expect(l.grossPaise).toBe(l.quantity * l.ratePaise);
    }
  });
});

describe("planted errors", () => {
  it("covers every kind", () => {
    const kinds = new Set(sample.planted.map((p) => p.kind));
    expect([...kinds].sort()).toEqual(
      ["after_end", "excluded_pack", "free_over", "free_under", "given_below_slab", "outdated_scheme_rate", "sku_not_in_scheme", "wrong_slab"],
    );
  });

  it("is found by the engine with the planted status, reason and amounts", () => {
    for (const p of sample.planted) {
      const r = results.get(p.lineKey)!;
      expect({ status: r.status, reason: r.reason, expected: r.expectedPaise, given: r.givenPaise }, `${p.kind} ${p.lineKey}`).toEqual({
        status: p.status,
        reason: p.reason,
        expected: p.expectedPaise,
        given: p.givenPaise,
      });
    }
  });

  it("is the only thing wrong: every other history line is qualifies, below slab or not evaluated", () => {
    const planted = new Set(sample.planted.map((p) => p.lineKey));
    for (const l of sample.history) {
      if (planted.has(lineKey(l))) continue;
      expect(["qualifies", "below_slab", "not_evaluated"]).toContain(results.get(lineKey(l))!.status);
    }
  });

  it("includes qualifying invoices the seeded claims never claimed", () => {
    expect(sample.neverClaimed).toHaveLength(14);
    const claimed = new Set(sample.claims.flatMap((c) => c.lines.map((l) => l.lineKey)));
    for (const k of sample.neverClaimed) {
      expect(claimed.has(k)).toBe(false);
      expect(results.get(k)!.claimablePaise).toBeGreaterThan(0);
    }
  });
});

describe("daily check sample", () => {
  const daily = Object.fromEntries(sample.daily.map((l) => [l.voucherNo, results.get(lineKey(l))!]));

  it("shows the wrong slab, the ended scheme, the excluded pack and the forgotten discount", () => {
    expect(daily["INV-2291"]).toMatchObject({ status: "benefit_mismatch", reason: "wrong_slab", detail: { slabBp: 200, givenBp: 300 } });
    expect(daily["INV-2292"]).toMatchObject({ status: "outside_window", reason: "after_end" });
    expect(daily["INV-2293"]).toMatchObject({ status: "sku_not_covered", reason: "sku_excluded" });
    expect(daily["INV-2290"]).toMatchObject({ status: "benefit_mismatch", reason: "under_given" });
    expect(daily["INV-2288"].status).toBe("qualifies");
    expect(daily["INV-2289"].status).toBe("qualifies");
  });

  it("puts Sharma Stores in the 2% slab at roughly Rs 62,000 for the month", () => {
    const base = daily["INV-2291"].detail!.monthBasePaise!;
    expect(base).toBeGreaterThan(6_000_000);
    expect(base).toBeLessThan(6_400_000);
  });
});

describe("seeded claims", () => {
  it("add up, hold each line once, and leave December unclaimed", () => {
    const keys = sample.claims.flatMap((c) => c.lines.map((l) => l.lineKey));
    expect(new Set(keys).size).toBe(keys.length);
    for (const c of sample.claims) {
      expect(c.totalPaise).toBe(c.lines.reduce((s, l) => s + l.amountPaise, 0));
      expect(c.period < "2026-12").toBe(true);
      expect(c.settledPaise).toBe(c.totalPaise - c.shortPaid.reduce((s, l) => s + l.amountPaise, 0));
    }
  });

  it("claim the same amounts the engine says are owed, apart from the lines left out", () => {
    const owed = buildClaims([...results.values()].filter((r) => sample.history.some((l) => lineKey(l) === r.lineKey)), sample.history)
      .filter((c) => c.month < "2026-12")
      .reduce((s, c) => s + c.totalPaise, 0);
    const claimed = sample.claims.reduce((s, c) => s + c.totalPaise, 0);
    const left = sample.neverClaimed.reduce((s, k) => s + results.get(k)!.claimablePaise, 0);
    expect(claimed + left).toBe(owed);
  });
});

describe("golden file", () => {
  it("matches samples/golden.json, which `pnpm samples` writes", () => {
    const committed = JSON.parse(readFileSync("samples/golden.json", "utf8"));
    expect(buildGolden(sample)).toEqual(committed);
  });

  it("reports a headline whose parts add up", () => {
    const { headline } = buildGolden(sample);
    expect(headline.owedPaise - headline.claimedPaise).toBe(headline.notYetClaimedPaise);
    expect(headline.claimedPaise - headline.settledPaise).toBe(headline.shortPaidPaise);
    expect(headline.notYetClaimedPaise).toBeGreaterThan(0);
  });
});

describe("register files", () => {
  it("writes one CSV row per line and an item master with 60 SKUs", () => {
    expect(layoutACsv(sample.history).trim().split("\n")).toHaveLength(sample.history.length + 1);
    expect(itemMasterCsv().trim().split("\n")).toHaveLength(61);
  });

  it("writes the December lines to a workbook with title rows above the header", async () => {
    const december = sample.history.filter((l) => l.date.startsWith("2026-12"));
    const book = new (await import("exceljs")).default.Workbook();
    await book.xlsx.load((await layoutBXlsx(december, "Sales Register 1-Dec-26 to 27-Dec-26")) as never);
    const sheet = book.worksheets[0];
    expect(sheet.getRow(4).getCell(2).value).toBe("Voucher Number");
    expect(sheet.rowCount).toBe(december.length + 4);
  });
});
