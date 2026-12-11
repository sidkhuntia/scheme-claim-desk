import { describe, expect, it } from "vitest";
import { skus } from "@/sample/catalogue";
import { circular, modelAnswer } from "./__fixtures__/circulars";
import { buildDraft } from "./draft";
import { describeBlocker, applyEdit, readiness, startState, type Context, type Edit, type IntakeState } from "./state";
import { describeValue, parseFieldInput, toInputText } from "./input";
import type { FieldKey } from "./fields";
import { normaliseReading } from "./wire";

const ctx = (brand: "sun" | "kir" | "nir", name: string): Context => ({
  catalogue: skus.filter((s) => s.brandId === brand).map((s) => ({ id: s.id, name: s.name })),
  brandName: name,
});
const sun = ctx("sun", "Sunrise Biscuits");

function start(id: string, c: Context, transcribe = false): IntakeState {
  const doc = circular(id).document;
  return startState(buildDraft(normaliseReading(modelAnswer(id, transcribe)), doc), c);
}

function must(state: IntakeState, edit: Edit, c: Context): IntakeState {
  const res = applyEdit(state, edit, c);
  if (!res.ok) throw new Error(res.message);
  return res.state;
}

describe("the rule card flow", () => {
  it("a clean circular needs only the two questions answered", () => {
    let s = start("sun-dec-slab", sun);
    expect(readiness(s).openQuestions).toEqual([]);
    expect(readiness(s).canConfirm).toBe(true);
    s = must(s, { kind: "clear", key: "combinable" }, sun);
    expect(readiness(s).canConfirm).toBe(false);
    expect(readiness(s).blockers).toEqual([{ code: "ambiguity", key: "combinable" }]);
    s = must(s, { kind: "set", key: "combinable", raw: "no" }, sun);
    expect(readiness(s).canConfirm).toBe(true);
  });

  it("the photo cannot be confirmed until every field is ticked and the questions answered", () => {
    const kir = ctx("kir", "Kiran Home Care");
    let s = start("kir-dw-q4", kir, true);
    expect(readiness(s).canConfirm).toBe(false);
    for (const key of Object.keys(s.draft.fields) as FieldKey[]) s = must(s, { kind: "tick", key }, kir);
    s = must(s, { kind: "set", key: "valueBasis", raw: "pre_gst" }, kir);
    s = must(s, { kind: "set", key: "combinable", raw: "no" }, kir);
    expect(readiness(s).blockers).toEqual([]);
    expect(readiness(s).canConfirm).toBe(true);
  });

  it("editing the covered products remaps them", () => {
    let s = start("sun-dec-slab", sun);
    s = must(s, { kind: "set", key: "coveredSkus", raw: "Glucose Biscuit\nCream Sandwich" }, sun);
    expect(s.mapping.covered.map((m) => m.wording)).toEqual(["Glucose Biscuit", "Cream Sandwich"]);
    expect(s.mapping.covered.every((m) => m.skuIds.length > 0)).toBe(true);
  });

  it("a wording that matches nothing blocks until the person maps it", () => {
    let s = start("sun-dec-slab", sun);
    s = must(s, { kind: "set", key: "coveredSkus", raw: "Festive hampers" }, sun);
    expect(readiness(s).mappingBlockers).toEqual([{ code: "unmapped", list: "covered", wording: "Festive hampers" }]);
    s = must(s, { kind: "map", list: "covered", wording: "Festive hampers", skuIds: [sun.catalogue[0].id] }, sun);
    expect(readiness(s).canConfirm).toBe(true);
  });

  it("refuses a mapping to an item outside the catalogue", () => {
    const s = start("sun-dec-slab", sun);
    expect(applyEdit(s, { kind: "map", list: "covered", wording: "Marie Gold", skuIds: ["KIR-DISHWL-500ML"] }, sun)).toMatchObject({ ok: false });
  });

  it("changing the type drops fields that no longer apply", () => {
    let s = start("sun-dec-slab", sun);
    s = must(s, { kind: "type", type: "flat_percent" }, sun);
    expect(s.draft.fields.slabs).toBeUndefined();
    expect(s.draft.fields.schemeCode).toBeDefined();
    expect(readiness(s).blockers).toContainEqual({ code: "missing", key: "percent" });
  });

  it("rejects a field the type cannot have, and bad input", () => {
    const s = start("sun-dec-slab", sun);
    expect(applyEdit(s, { kind: "set", key: "buyQty", raw: "10" }, sun)).toMatchObject({ ok: false });
    expect(applyEdit(s, { kind: "set", key: "validTo", raw: "31/12/2026" }, sun)).toMatchObject({ ok: false });
  });

  it("explains every blocker in words", () => {
    const photo = start("kir-dw-q4", ctx("kir", "Kiran Home Care"), true);
    for (const b of readiness(photo).blockers) expect(describeBlocker(b).length).toBeGreaterThan(10);
  });
});

describe("typed input", () => {
  const roundTrips: [FieldKey, unknown][] = [
    ["schemeCode", "SUN-DEC-SLAB"],
    ["validFrom", "2026-12-01"],
    ["coveredSkus", ["Glucose Biscuit", "Marie Gold"]],
    ["combinable", false],
    ["valueBasis", "pre_gst"],
    ["slabs", [{ minRupees: 50000, percent: 2 }, { minRupees: 100000, percent: 3 }]],
    ["percent", 4],
    ["buyQty", 10],
  ];
  it.each(roundTrips)("%s reads back what it prints", (key, value) => {
    expect(parseFieldInput(key, toInputText(key, value))).toEqual({ ok: true, value });
  });

  it("reads slabs the ways people write them", () => {
    expect(parseFieldInput("slabs", "Rs 50,000 - 2%\n₹1,00,000: 3")).toEqual({
      ok: true,
      value: [{ minRupees: 50000, percent: 2 }, { minRupees: 100000, percent: 3 }],
    });
  });

  it.each([
    ["slabs", "fifty thousand 2"],
    ["slabs", "50000 150"],
    ["percent", "0"],
    ["percent", "101"],
    ["buyQty", "1.5"],
    ["validTo", "2026-02-30"],
    ["coveredSkus", "  \n "],
  ] as [FieldKey, string][])("rejects %s = %j", (key, raw) => {
    expect(parseFieldInput(key, raw).ok).toBe(false);
  });

  it("describes values for the card", () => {
    expect(describeValue("slabs", [{ minRupees: 100000, percent: 3 }])).toBe("₹1,00,000 and above: 3%");
    expect(describeValue("valueBasis", "pre_gst")).toBe("Before GST");
  });
});
