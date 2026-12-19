import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lineKey } from "@/engine";
import { retailers, skus } from "@/sample/catalogue";
import { buildSample } from "@/sample/invoices";
import { confirmedSampleRules } from "@/sample/schemes";
import { analyse } from "@/imports/analyse";
import type { StoredLine } from "@/imports/store";
import { checkToday } from "./daily";

// The demo's "Load six sample invoices" button posts public/samples/daily-check-28-dec.csv to the
// same action as an upload. This reads that very file through the real parser and the real engine.
const catalogue = skus.map((s) => ({ id: s.id, name: s.name, code: s.id, brandId: s.brandId }));
const sample = buildSample();
const retailerName = new Map(retailers.map((r) => [r.id, r.name]));
const stored: StoredLine[] = sample.history.map((line) => ({ id: lineKey(line), line, retailerName: retailerName.get(line.retailerId)! }));

describe("the six sample invoices from the served CSV", () => {
  it("is the same file as the one in samples/", () => {
    expect(readFileSync("public/samples/daily-check-28-dec.csv", "utf8")).toBe(readFileSync("samples/daily-check-28-dec.csv", "utf8"));
  });

  it("parses, matches the catalogue, and produces the six expected outcomes", async () => {
    const a = await analyse({ bytes: new Uint8Array(readFileSync("public/samples/daily-check-28-dec.csv")), fileName: "daily-check-28-dec.csv", catalogue });
    if (!a.ok) throw new Error(a.message);
    expect(a.ready).toBe(true);
    expect(a.lines).toHaveLength(6);

    const ids = new Map(retailers.map((r) => [r.name, r.id]));
    const rules = confirmedSampleRules().map((r) => ({ ...r, schemeCode: r.versionId }));
    const out = checkToday(a.lines, stored, ids, rules, (id) => skus.find((s) => s.id === id)?.name ?? id);

    const outcome = Object.fromEntries(out.rows.map((r) => [r.voucherNo, r.evidence.status + (r.evidence.differencePaise < 0 ? "/under" : "")]));
    expect(outcome).toEqual({
      "INV-2288": "qualifies",
      "INV-2289": "qualifies",
      "INV-2290": "benefit_mismatch/under",
      "INV-2291": "benefit_mismatch",
      "INV-2292": "outside_window",
      "INV-2293": "sku_not_covered",
    });
    expect([out.matches, out.toFix]).toEqual([2, 4]);
  });
});
