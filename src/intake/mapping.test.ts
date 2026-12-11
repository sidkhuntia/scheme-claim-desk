import { describe, expect, it } from "vitest";
import { skus } from "@/sample/catalogue";
import { confirmedSampleRules, sampleSchemes } from "@/sample/schemes";
import { buildDraft } from "./draft";
import { checkSuggestion, mapDraft, mappedSkus, mappingBlockers, matchWording, setMapping } from "./mapping";
import { circular, modelAnswer } from "./__fixtures__/circulars";
import { normaliseReading } from "./wire";

const catalogue = skus.map((s) => ({ id: s.id, name: `${s.name}` }));
const brandNames = { sun: "Sunrise Biscuits", kir: "Kiran Home Care", nir: "Nirmal Dairy" } as const;
const of = (brandId: keyof typeof brandNames) => catalogue.filter((c) => c.id.toLowerCase().startsWith(brandId));
const ids = (xs: { id: string }[]) => xs.map((x) => x.id).sort();

describe("matchWording", () => {
  it("maps a product family to every pack size", () => {
    const got = matchWording("Glucose Biscuit", of("sun"), brandNames.sun);
    expect(got.sort()).toEqual(ids(of("sun").filter((c) => c.name.includes("Glucose Biscuit"))));
    expect(got).toHaveLength(4);
  });

  it("keeps Powder and Bar apart", () => {
    const powder = matchWording("Power Wash Detergent Powder", of("kir"), brandNames.kir);
    const bar = matchWording("Power Wash Detergent Bar", of("kir"), brandNames.kir);
    expect(powder).toHaveLength(4);
    expect(bar).toHaveLength(2);
    expect(powder.filter((id) => bar.includes(id))).toEqual([]);
  });

  it("uses a pack size when the wording gives one", () => {
    expect(matchWording("Nirmal Pure Ghee 500 ml", of("nir"), brandNames.nir)).toEqual(["NIR-PURGHE-500ML"]);
    expect(matchWording("Dish Wash Liquid 1 l", of("kir"), brandNames.kir)).toHaveLength(1);
    expect(matchWording("Dish Wash Liquid 1000 ml", of("kir"), brandNames.kir)).toHaveLength(1);
  });

  it("maps a bare pack size across the brand", () => {
    const got = matchWording("50 g packs", of("sun"), brandNames.sun);
    expect(got).toHaveLength(2);
    expect(got.every((id) => id.endsWith("-50G"))).toBe(true);
  });

  it("does not mix grams with millilitres", () => {
    expect(matchWording("500 ml", of("sun"), brandNames.sun)).toEqual([]);
  });

  it("returns nothing for wording it cannot place", () => {
    expect(matchWording("Festive hampers", catalogue, "")).toEqual([]);
    expect(matchWording("all products", catalogue, "")).toEqual([]);
  });
});

describe("mapping every sample scheme", () => {
  const supported = sampleSchemes.filter((s) => s.rule);

  it.each(supported.map((s) => [s.schemeCode, s] as const))("%s matches the hand-checked mapping", (_, scheme) => {
    const c = circular(scheme.circularId);
    const draft = buildDraft(normaliseReading(modelAnswer(scheme.circularId, !c.document.hasTextLayer)), c.document);
    const set = mapDraft(draft, of(scheme.brandId as keyof typeof brandNames), brandNames[scheme.brandId as keyof typeof brandNames]);
    expect(mappingBlockers(set)).toEqual([]);
    const sorted = (xs: string[]) => [...xs].sort();
    expect(sorted(set.covered.flatMap((m) => m.skuIds))).toEqual(sorted(scheme.covered.flatMap((m) => m.skuIds)));
    expect(sorted(set.excluded.flatMap((m) => m.skuIds))).toEqual(sorted(scheme.excluded.flatMap((m) => m.skuIds)));
  });

  it("produces the ids the confirmed sample rules carry", () => {
    for (const confirmed of confirmedSampleRules()) {
      const scheme = supported.find((s) => s.versionId === confirmed.versionId)!;
      const c = circular(scheme.circularId);
      const draft = buildDraft(normaliseReading(modelAnswer(scheme.circularId, !c.document.hasTextLayer)), c.document);
      const set = mapDraft(draft, of(scheme.brandId as keyof typeof brandNames), brandNames[scheme.brandId as keyof typeof brandNames]);
      expect(mappedSkus(set).coveredSkuIds).toEqual([...confirmed.coveredSkuIds].sort());
    }
  });
});

describe("a person's changes", () => {
  const draft = () => {
    const c = circular("sun-dec-slab");
    return buildDraft(normaliseReading(modelAnswer("sun-dec-slab")), c.document);
  };

  it("keeps a hand-picked list when the wording is mapped again", () => {
    const first = mapDraft(draft(), of("sun"), brandNames.sun);
    const edited = setMapping(first, "covered", "Marie Gold", ["SUN-MARGOL-100G"]);
    const again = mapDraft(draft(), of("sun"), brandNames.sun, edited);
    expect(again.covered.find((m) => m.wording === "Marie Gold")).toMatchObject({ via: "user", skuIds: ["SUN-MARGOL-100G"] });
    expect(again.covered.find((m) => m.wording === "Glucose Biscuit")?.via).toBe("match");
  });

  it("blocks an unmapped wording until it is mapped", () => {
    const set = setMapping(mapDraft(draft(), of("sun"), brandNames.sun), "covered", "Marie Gold", []);
    expect(mappingBlockers(set)).toEqual([{ code: "unmapped", list: "covered", wording: "Marie Gold" }]);
  });

  it("insists on exactly one free product", () => {
    const set = { covered: [], excluded: [], free: { wording: "Ghee", skuIds: ["a", "b"], via: "user" as const } };
    expect(mappingBlockers(set)).toEqual([{ code: "free_not_one", wording: "Ghee", count: 2 }]);
  });
});

describe("checkSuggestion", () => {
  it("drops ids that are not in the catalogue", () => {
    expect(checkSuggestion(["SUN-MARGOL-100G", "NOPE-1", "SUN-MARGOL-100G"], catalogue)).toEqual(["SUN-MARGOL-100G"]);
  });
});
