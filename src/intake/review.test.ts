import { describe, expect, it } from "vitest";
import { scriptedModel } from "@/lib/ai/__fixtures__/models";
import { clearField, confirmField, setByUser, ambiguitiesOf, type Draft } from "./draft";
import { extractCircular } from "./extract";
import type { FieldKey } from "./fields";
import { ALLOWED_FIELDS } from "./fields";
import { circular, circularIds, modelAnswer } from "./__fixtures__/circulars";
import { benefitSummary, compareDrafts, groupFields, isUnresolved, nextUnresolved, reviewLabel } from "./review";

async function draftOf(id: string): Promise<Draft> {
  const c = circular(id);
  const res = await extractCircular(
    { bytes: c.bytes, contentType: c.contentType },
    { model: scriptedModel(modelAnswer(id, id === "kir-dw-q4")), backoffMs: 0 },
  );
  if (!res.ok) throw new Error(`extraction failed for ${id}`);
  return res.data.draft;
}

const keysOf = (d: Draft): FieldKey[] =>
  d.type === "unsupported" ? [] : ALLOWED_FIELDS[d.type].filter((k) => d.fields[k] || true);

describe("reviewLabel", () => {
  it("names each state with the five labels", async () => {
    const d = await draftOf("sun-dec-slab");
    expect(reviewLabel(d.fields.validTo)).toBe("Source matched");
    expect(reviewLabel(undefined)).toBe("No source found");
    expect(reviewLabel({ value: 1, quote: "", page: 1, status: "user" })).toBe("Entered manually");
    expect(reviewLabel(confirmField(d, "validTo").fields.validTo)).toBe("Confirmed");
    expect(reviewLabel({ value: 1, quote: "x", page: 1, status: "unverified", problem: "quote_not_found" })).toBe("No source found");
    expect(reviewLabel({ value: 1, quote: "x", page: 1, status: "unverified", problem: "value_not_in_quote" })).toBe("Needs review");
    expect(reviewLabel({ value: 1, quote: "x", page: 1, status: "transcribed" })).toBe("Needs review");
  });

  it("a photo reading needs review until ticked", async () => {
    const d = await draftOf("kir-dw-q4");
    const labels = Object.values(d.fields).map((f) => reviewLabel(f));
    expect(labels.every((l) => l === "Needs review")).toBe(true);
    expect(isUnresolved("Needs review")).toBe(true);
    expect(isUnresolved("Confirmed")).toBe(false);
  });
});

describe("the seven sample circulars, read without the live model", () => {
  it("covers every fixture", () => {
    expect(circularIds).toHaveLength(7);
  });

  it.each(circularIds)("%s: every field is labelled and the summary is sensible", async (id) => {
    const d = await draftOf(id);
    if (d.type === "unsupported") {
      expect(benefitSummary(d)).toBeNull();
      expect(groupFields(keysOf(d))).toEqual([]);
      return;
    }
    expect(benefitSummary(d)).toMatch(/\S/);
    for (const [, f] of Object.entries(d.fields)) {
      expect(["Source matched", "Needs review"]).toContain(reviewLabel(f));
    }
  });
});

describe("nextUnresolved", () => {
  it("walks the fields that still need a person, in review order, and ends at null", async () => {
    let d = clearField(clearField(await draftOf("sun-dec-slab"), "validFrom"), "slabs");
    const keys = keysOf(d);
    const asked = new Set<FieldKey>(ambiguitiesOf(d).map((a) => a.key));
    const first = nextUnresolved(keys, d, asked);
    expect(first).toBe("validFrom");
    const seen: FieldKey[] = [];
    let cur = nextUnresolved(keys, d, asked);
    while (cur && seen.length < 20) {
      seen.push(cur);
      d = setByUser(d, cur, d.fields[cur]?.value ?? (cur === "combinable" ? false : "pre_gst"));
      asked.delete(cur);
      cur = nextUnresolved(keys, d, asked);
    }
    expect(cur).toBeNull();
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("an optional field the circular does not carry is not unresolved", async () => {
    const d = clearField(await draftOf("sun-dec-slab"), "claimDeadline");
    expect(nextUnresolved(keysOf(d), d, new Set())).toBeNull();
  });

  it("a cleared field is unresolved", async () => {
    const d = clearField(await draftOf("sun-dec-slab"), "slabs");
    expect(nextUnresolved(keysOf(d), d, new Set())).toBe("slabs");
  });

  it("moves past the field given", async () => {
    let d = await draftOf("sun-dec-slab");
    d = clearField(clearField(d, "validFrom"), "slabs");
    const keys = keysOf(d);
    expect(nextUnresolved(keys, d, new Set())).toBe("validFrom");
    expect(nextUnresolved(keys, d, new Set(), "validFrom")).toBe("slabs");
  });
});

describe("compareDrafts: the Sunrise revision", () => {
  it("shows what the revising circular changed", async () => {
    const oldD = await draftOf("sun-oct-12");
    const revised = await draftOf("sun-nov-14");
    const keys = [...new Set([...keysOf(oldD), ...keysOf(revised)])];
    const changes = compareDrafts(oldD, revised, keys);
    expect(changes.length).toBeGreaterThan(0);
    for (const c of changes) expect(c.before === c.after).toBe(false);
  });

  it("is empty for a draft against itself", async () => {
    const d = await draftOf("sun-dec-slab");
    expect(compareDrafts(d, d, keysOf(d))).toEqual([]);
  });

  it("reports added and removed fields", async () => {
    const d = await draftOf("sun-dec-slab");
    const without = clearField(d, "validTo");
    expect(compareDrafts(d, without, ["validTo"])[0]).toMatchObject({ kind: "removed", after: null });
    expect(compareDrafts(without, d, ["validTo"])[0]).toMatchObject({ kind: "added", before: null });
  });
});

describe("groupFields", () => {
  it("keeps review order and drops empty groups", () => {
    const g = groupFields(["slabs", "validFrom", "schemeCode", "validTo"]);
    expect(g.map((x) => x.id)).toEqual(["identity", "dates", "benefit"]);
    expect(g[1].keys).toEqual(["validFrom", "validTo"]);
  });
});
