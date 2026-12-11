import type { Provenanced, SchemeRule } from "./rule";
import type { ConfirmedRule, InvoiceLine } from "./types";

export const quoted = <T>(value: T, quote = "circular text", page = 1): Provenanced<T> => ({
  value,
  quote,
  page,
  source: "verified",
});

const base = {
  schemeCode: quoted("SUN-DEC"),
  validFrom: quoted("2026-12-01", "valid from 1 December 2026"),
  validTo: quoted("2026-12-31", "valid till 31 December 2026"),
  coveredSkus: quoted(["Glucose Biscuit"], "on Glucose Biscuit packs"),
};

export function slabRule(over: Partial<ConfirmedRule> = {}): ConfirmedRule {
  const rule: SchemeRule = {
    ...base,
    type: "slab_monthly_value",
    slabs: quoted(
      [
        { minPaise: 5_000_000, percentBp: 200 },
        { minPaise: 10_000_000, percentBp: 300 },
      ],
      "2% on purchases of Rs 50,000 or more, 3% on Rs 1,00,000 or more",
    ),
  };
  return { versionId: "v-slab", brandId: "b1", rule, coveredSkuIds: ["s1", "s2"], excludedSkuIds: [], ...over };
}

export function flatRule(over: Partial<ConfirmedRule> = {}): ConfirmedRule {
  const rule: SchemeRule = { ...base, type: "flat_percent", percentBp: quoted(500, "flat 5% off") };
  return { versionId: "v-flat", brandId: "b1", rule, coveredSkuIds: ["s1", "s2"], excludedSkuIds: [], ...over };
}

export function freeRule(over: Partial<ConfirmedRule> = {}): ConfirmedRule {
  const rule: SchemeRule = {
    ...base,
    type: "free_goods",
    buyQty: quoted(10, "buy 10"),
    freeQty: quoted(1, "get 1 free"),
  };
  return { versionId: "v-free", brandId: "b1", rule, coveredSkuIds: ["s1", "s2"], excludedSkuIds: [], ...over };
}

let seq = 0;
export function line(over: Partial<InvoiceLine> = {}): InvoiceLine {
  seq += 1;
  return {
    voucherNo: `INV-${seq}`,
    lineNo: 1,
    date: "2026-12-10",
    retailerId: "r1",
    skuId: "s1",
    brandId: "b1",
    quantity: 10,
    freeQuantity: 0,
    ratePaise: 100_00,
    grossPaise: 1_000_00,
    gstPaise: 120_00,
    discountGivenPaise: 0,
    ...over,
  };
}
