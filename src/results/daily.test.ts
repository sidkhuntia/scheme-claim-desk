import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lineKey } from "@/engine";
import { retailers, skuById } from "@/sample/catalogue";
import { buildSample } from "@/sample/invoices";
import { confirmedSampleRules } from "@/sample/schemes";
import type { ResolvedLine } from "@/imports/analyse";
import type { StoredLine } from "@/imports/store";
import { checkToday } from "./daily";

const sample = buildSample();
const rules = confirmedSampleRules().map((r) => ({ ...r, schemeCode: r.versionId }));
const name = new Map(retailers.map((r) => [r.id, r.name]));
const ids = new Map(retailers.map((r) => [r.name, r.id]));
const stored: StoredLine[] = sample.history.map((line) => ({ id: lineKey(line), line, retailerName: name.get(line.retailerId)! }));

const asResolved = (): ResolvedLine[] =>
  sample.daily.map((l) => ({
    voucherNo: l.voucherNo, lineNo: l.lineNo, date: l.date, retailerName: name.get(l.retailerId)!, itemName: "", quantity: l.quantity,
    freeQuantity: l.freeQuantity, ratePaise: l.ratePaise, grossPaise: l.grossPaise, gstPaise: l.gstPaise, discountGivenPaise: l.discountGivenPaise,
    skuId: l.skuId, brandId: l.brandId,
  }));

const item = (id: string) => skuById.get(id)?.name ?? id;

describe("checkToday", () => {
  it("catches the invoice that gives the wrong slab, with the month to date", () => {
    const out = checkToday(asResolved(), stored, ids, rules, item);
    const wrong = out.rows.filter((r) => r.voucherNo === "INV-2291");
    expect(wrong.some((r) => r.attention && r.text.includes("Sharma Stores is at ₹61,5") && r.text.includes("the slab is 2%"))).toBe(true);
    expect(out.toFix).toBeGreaterThan(0);
    expect(out.rows).toHaveLength(sample.daily.length);
  });

  it("agrees with the golden file on every line of today's file", () => {
    const golden: { lineKey: string; status: string; expectedPaise: number; givenPaise: number }[] = JSON.parse(readFileSync("samples/golden.json", "utf8")).dailyCheck;
    const out = checkToday(asResolved(), stored, ids, rules, item);
    expect(out.rows).toHaveLength(golden.length);
    out.rows.forEach((r, i) => {
      expect(r.voucherNo, golden[i].lineKey).toBe(golden[i].lineKey.split("#")[0]);
      expect([r.expectedPaise, r.givenPaise]).toEqual([golden[i].expectedPaise, golden[i].givenPaise]);
      expect(r.attention).toBe(["benefit_mismatch", "outside_window", "sku_not_covered"].includes(golden[i].status));
    });
  });

  it("judges a slab on the month to date, so the history matters", () => {
    const alone = checkToday(asResolved(), [], ids, rules, item);
    const withHistory = checkToday(asResolved(), stored, ids, rules, item);
    expect(alone.rows.map((r) => r.text)).not.toEqual(withHistory.rows.map((r) => r.text));
  });

  it("does not count an invoice twice when it is already stored under the same voucher number", () => {
    const again: StoredLine[] = [...stored, ...sample.daily.map((line) => ({ id: lineKey(line), line, retailerName: name.get(line.retailerId)! }))];
    expect(checkToday(asResolved(), again, ids, rules, item).rows.map((r) => r.text)).toEqual(checkToday(asResolved(), stored, ids, rules, item).rows.map((r) => r.text));
  });

  it("copes with a retailer that is not in the data yet", () => {
    const fresh = asResolved().map((l) => ({ ...l, retailerName: "A New Retailer" }));
    expect(() => checkToday(fresh, stored, ids, rules, item)).not.toThrow();
  });
});

describe("checkToday on the six sample invoices", () => {
  const out = checkToday(asResolved(), stored, ids, rules, item);
  const by = Object.fromEntries(out.rows.map((r) => [r.voucherNo, r]));

  it("two qualify and four need attention", () => {
    expect(out.matches).toBe(2);
    expect(out.toFix).toBe(4);
    expect(["INV-2288", "INV-2289"].map((v) => by[v].attention)).toEqual([false, false]);
  });

  it("gives each of the four its own outcome", () => {
    expect(by["INV-2290"].evidence.status).toBe("benefit_mismatch");
    expect(by["INV-2290"].evidence.differencePaise).toBeLessThan(0); // under-given
    expect(by["INV-2291"].text).toContain("the slab is 2%"); // wrong slab
    expect(by["INV-2292"].evidence.status).toBe("outside_window"); // outside the scheme period
    expect(by["INV-2293"].evidence.status).toBe("sku_not_covered"); // excluded SKU
  });

  it("INV-2291: ₹79.20 given, ₹52.80 allowed, ₹26.40 excess", () => {
    expect([by["INV-2291"].givenPaise, by["INV-2291"].expectedPaise, by["INV-2291"].variancePaise]).toEqual([7920, 5280, 2640]);
  });

  it("totals excess given and the shortfall owed to a retailer apart", () => {
    expect(out.excessPaise).toBe(2640 + 32000 + 3800);
    expect(out.shortfallPaise).toBe(15360);
  });

  it("counts a voucher that is already stored, and saves only the new ones", () => {
    const again = checkToday(asResolved(), [...stored, ...sample.daily.slice(0, 2).map((line) => ({ id: lineKey(line), line, retailerName: name.get(line.retailerId)! }))], ids, rules, item);
    expect(again.storedVouchers).toBe(2);
    expect(again.newVouchers).toBe(4);
    expect(again.rows.filter((r) => r.alreadyStored).map((r) => r.voucherNo)).toEqual(["INV-2288", "INV-2289"]);
    expect(out.newVouchers).toBe(6);
  });

  it("builds only from the stored result: the source file is the one the app serves", () => {
    const csv = readFileSync("public/samples/daily-check-28-dec.csv", "utf8");
    expect(csv.split("\n").filter((l) => l.includes(",Sales,")).map((l) => l.split(",")[3])).toEqual(["INV-2288", "INV-2289", "INV-2290", "INV-2291", "INV-2292", "INV-2293"]);
  });
});
