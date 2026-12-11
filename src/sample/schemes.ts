import { circulars } from "./circulars";
import { skus, skusOf, type Sku } from "./catalogue";
import type { Provenanced, SchemeRule } from "@/engine";
import type { ConfirmedRule } from "@/engine";

const v = <T>(value: T, quote: string, page = 1): Provenanced<T> => ({ value, quote, page, source: "verified" });
// A value a person worked out or typed, not one the circular states.
const byUser = <T>(value: T, quote: string, page = 1): Provenanced<T> => ({ value, quote, page, source: "user" });

export type SchemeMapping = { circularText: string; skuIds: string[] };

export type SampleScheme = {
  circularId: string;
  schemeCode: string;
  brandId: string;
  // null when the circular describes a type the engine does not support
  rule: SchemeRule | null;
  versionId: string;
  version: number;
  covered: SchemeMapping[];
  excluded: SchemeMapping[];
};

const family = (brandId: string, name: string): Sku[] => skusOf(brandId).filter((s) => s.family === name);
const ids = (xs: Sku[]) => xs.map((s) => s.id);
const mapping = (circularText: string, xs: Sku[]): SchemeMapping => ({ circularText, skuIds: ids(xs) });

const sunDecSlab: SchemeRule = {
  type: "slab_monthly_value",
  schemeCode: v("SUN-DEC-SLAB", "Scheme Code SUN-DEC-SLAB"),
  validFrom: v("2026-12-01", "1 December 2026 to 31 December 2026"),
  validTo: v("2026-12-31", "1 December 2026 to 31 December 2026"),
  coveredSkus: v(["Glucose Biscuit", "Marie Gold"], "Glucose Biscuit and Marie Gold, all pack sizes"),
  excludedSkus: v(["50 g packs"], "all pack sizes excluding 50 g packs"),
  claimDeadline: v("2027-01-15", "claims with retailer-wise details by 15 January 2027", 2),
  combinable: v(false, "not valid with any other ongoing scheme", 2),
  valueBasis: v("pre_gst", "net value before GST", 2),
  slabs: v(
    [
      { minPaise: 5_000_000, percentBp: 200 },
      { minPaise: 10_000_000, percentBp: 300 },
    ],
    "Rs 50,000 and above 2% on net value Rs 1,00,000 and above 3% on net value",
  ),
};

const kirDishWash: SchemeRule = {
  type: "flat_percent",
  schemeCode: v("KIR-DW-Q4", "Scheme Code KIR-DW-Q4"),
  validFrom: v("2026-10-01", "Valid from 1 October 2026 till 31 December 2026"),
  validTo: v("2026-12-31", "Valid from 1 October 2026 till 31 December 2026"),
  coveredSkus: v(["Kiran Dish Wash Liquid", "Kiran Dish Wash Bar"], "Kiran Dish Wash Liquid and Kiran Dish Wash Bar, all packs"),
  claimDeadline: byUser("2027-01-30", "within 30 days of the scheme end"),
  // The circular says "invoice value" and nothing about GST: the person answered the question.
  valueBasis: byUser("pre_gst", "discount on invoice value"),
  percentBp: v(400, "4% discount on invoice value"),
};

const nirGhee: SchemeRule = {
  type: "free_goods",
  schemeCode: v("NIR-GHEE-B10G1", "Scheme Code NIR-GHEE-B10G1"),
  validFrom: v("2026-10-01", "from 1 October 2026 to 27 December 2026"),
  validTo: v("2026-12-27", "from 1 October 2026 to 27 December 2026"),
  coveredSkus: v(["Nirmal Pure Ghee 500 ml"], "Nirmal Pure Ghee 500 ml"),
  claimDeadline: v("2027-01-10", "Claims by 10 January 2027"),
  buyQty: v(10, "every 10 packs of Nirmal Pure Ghee 500 ml billed to a retailer, 1 pack is given free"),
  freeQty: v(1, "every 10 packs of Nirmal Pure Ghee 500 ml billed to a retailer, 1 pack is given free"),
};

// Printed as 1 to 30 November. The revised circular withdraws it from 9 November, so the
// confirmed version is the second one, with the end date entered by a person.
const sunOct12v2: SchemeRule = {
  type: "flat_percent",
  schemeCode: v("SUN-OCT-12", "Scheme Code SUN-OCT-12"),
  validFrom: v("2026-11-01", "1 November 2026 to 30 November 2026"),
  validTo: byUser("2026-11-08", "Scheme Code SUN-OCT-12 stands withdrawn with effect from 9 November 2026"),
  coveredSkus: v(["Cream Sandwich"], "Cream Sandwich, all pack sizes"),
  valueBasis: v("pre_gst", "net value before GST"),
  percentBp: v(300, "flat 3% discount on net value before GST"),
};

const sunNov14: SchemeRule = {
  type: "flat_percent",
  schemeCode: v("SUN-NOV-14", "Scheme Code SUN-NOV-14"),
  validFrom: v("2026-11-09", "9 November 2026 to 30 November 2026"),
  validTo: v("2026-11-30", "9 November 2026 to 30 November 2026"),
  coveredSkus: v(["Cream Sandwich"], "Cream Sandwich, all pack sizes"),
  claimDeadline: v("2026-12-10", "claims by 10 December 2026"),
  valueBasis: v("pre_gst", "net value before GST"),
  percentBp: v(400, "flat 4% discount on net value before GST"),
};

const kirDetSlab: SchemeRule = {
  type: "slab_monthly_value",
  schemeCode: v("KIR-DET-SLAB", "Scheme Code KIR-DET-SLAB"),
  validFrom: v("2026-10-01", "1 October 2026 to 31 December 2026"),
  validTo: v("2026-12-31", "1 October 2026 to 31 December 2026"),
  coveredSkus: v(
    ["Power Wash Detergent Powder", "Power Wash Detergent Bar"],
    "Power Wash Detergent Powder and Power Wash Detergent Bar, all packs",
  ),
  claimDeadline: v("2027-01-15", "Claims by 15 January 2027"),
  valueBasis: v("pre_gst", "excluding GST"),
  slabs: v(
    [
      { minPaise: 3_000_000, percentBp: 250 },
      { minPaise: 7_500_000, percentBp: 400 },
    ],
    "Rs 30,000 and above 2.5% on net value Rs 75,000 and above 4% on net value",
  ),
};

const spec = (
  circularId: string,
  rule: SchemeRule | null,
  schemeCode: string,
  covered: SchemeMapping[],
  excluded: SchemeMapping[] = [],
  version = 1,
): SampleScheme => ({
  circularId,
  schemeCode,
  brandId: circulars.find((c) => c.id === circularId)!.brandId,
  rule,
  version,
  versionId: `v-${schemeCode}-${version}`,
  covered,
  excluded,
});

export const sampleSchemes: SampleScheme[] = [
  spec(
    "sun-dec-slab",
    sunDecSlab,
    "SUN-DEC-SLAB",
    [mapping("Glucose Biscuit", family("sun", "Glucose Biscuit")), mapping("Marie Gold", family("sun", "Marie Gold"))],
    [mapping("50 g packs", skusOf("sun").filter((s) => s.packSize === 50 && s.unit === "g"))],
  ),
  spec("kir-dw-q4", kirDishWash, "KIR-DW-Q4", [
    mapping("Kiran Dish Wash Liquid", family("kir", "Dish Wash Liquid")),
    mapping("Kiran Dish Wash Bar", family("kir", "Dish Wash Bar")),
  ]),
  spec("nir-ghee-b10g1", nirGhee, "NIR-GHEE-B10G1", [
    mapping("Nirmal Pure Ghee 500 ml", skus.filter((s) => s.id === "NIR-PURGHE-500ML")),
  ]),
  spec("sun-oct-12", sunOct12v2, "SUN-OCT-12", [mapping("Cream Sandwich", family("sun", "Cream Sandwich"))], [], 2),
  spec("sun-nov-14", sunNov14, "SUN-NOV-14", [mapping("Cream Sandwich", family("sun", "Cream Sandwich"))]),
  spec("kir-det-slab", kirDetSlab, "KIR-DET-SLAB", [
    mapping("Power Wash Detergent Powder", family("kir", "Power Wash Detergent Powder")),
    mapping("Power Wash Detergent Bar", family("kir", "Power Wash Detergent Bar")),
  ]),
  spec("nir-display", null, "NIR-FRZ-DISP", []),
];

export const confirmedSampleRules = (): ConfirmedRule[] =>
  sampleSchemes.flatMap((s): ConfirmedRule[] =>
    s.rule === null
      ? []
      : [
          {
            versionId: s.versionId,
            brandId: s.brandId,
            rule: s.rule,
            coveredSkuIds: s.covered.flatMap((m) => m.skuIds),
            excludedSkuIds: s.excluded.flatMap((m) => m.skuIds),
          },
        ],
  );
