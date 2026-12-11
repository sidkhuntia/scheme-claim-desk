import { describe, expect, it } from "vitest";
import { hangingModel, permanentError, promptText, scriptedModel } from "@/lib/ai/__fixtures__/models";
import { buildDraft, clearField, confirmBlockers, confirmField, setByUser, toRule, ambiguitiesOf, type Draft } from "./draft";
import { extractCircular } from "./extract";
import type { FieldKey } from "./fields";
import { circular, circularIds, modelAnswer, ruleFields } from "./__fixtures__/circulars";
import { normaliseReading } from "./wire";

const fast = { backoffMs: 0 };

async function read(id: string, answer = modelAnswer(id, id === "kir-dw-q4")) {
  const c = circular(id);
  const model = scriptedModel(answer);
  const res = await extractCircular({ bytes: c.bytes, contentType: c.contentType }, { model, ...fast });
  return { res, model, c };
}

// What the person does on the rule card: fills the fields the circular does not state, ticks the
// transcribed ones, answers the open questions.
function personFinishes(draft: Draft, id: string): Draft {
  const rule = circular(id).rule!;
  let d = draft;
  for (const [key, f] of Object.entries(ruleFields(rule)) as [FieldKey, ReturnType<typeof ruleFields>[FieldKey] & object][]) {
    if (f.source === "user") d = setByUser(d, key, f.value, f.quote, f.page);
    else if (d.fields[key]?.status === "transcribed") d = confirmField(d, key);
  }
  return d;
}

describe("extractCircular on the sample circulars", () => {
  const supported = circularIds.filter((id) => circular(id).rule);

  it.each(supported)("%s: reads every stated field and verifies its quote", async (id) => {
    const { res } = await read(id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const stated = Object.entries(ruleFields(circular(id).rule!)).filter(([, f]) => f.source === "verified");
    for (const [key] of stated) {
      expect(res.data.draft.fields[key as FieldKey]?.status, key).toBe(id === "kir-dw-q4" ? "transcribed" : "verified");
    }
  });

  it.each(supported)("%s: becomes the expected rule once the person fills the gaps", async (id) => {
    const { res } = await read(id);
    if (!res.ok) throw new Error("extraction failed");
    const done = personFinishes(res.data.draft, id);
    const expectedKeys = new Set(Object.keys(ruleFields(circular(id).rule!)));
    let answered = done;
    for (const a of ambiguitiesOf(done)) {
      answered = a.key === "combinable" ? setByUser(answered, "combinable", false) : setByUser(answered, "valueBasis", "pre_gst");
    }
    expect(confirmBlockers(answered)).toEqual([]);
    const built = toRule(answered);
    if (!built.ok) throw new Error(built.message);
    const asked = ambiguitiesOf(done).map((a) => a.key).filter((k) => !expectedKeys.has(k));
    const rule = { ...built.rule } as Record<string, unknown>;
    for (const k of asked) delete rule[k];
    // Ticking a transcribed field makes it the person's own, so the photo's source differs.
    const comparable = (x: unknown) => (id === "kir-dw-q4" ? JSON.parse(JSON.stringify(x, (k, v) => (k === "source" ? undefined : v))) : x);
    expect(comparable(rule)).toEqual(comparable(circular(id).rule));
  });

  it("the photo's fields stay unconfirmed until a person ticks them", async () => {
    const { res } = await read("kir-dw-q4");
    if (!res.ok) throw new Error("extraction failed");
    const codes = confirmBlockers(res.data.draft).map((b) => b.code);
    expect(codes).toContain("unchecked_transcript");
  });

  it("a circular of an unsupported type cannot be confirmed", async () => {
    const { res } = await read("nir-display");
    if (!res.ok) throw new Error("extraction failed");
    expect(res.data.draft.type).toBe("unsupported");
    expect(confirmBlockers(res.data.draft)).toEqual([{ code: "unsupported_type" }]);
  });

  it("sends the text of a text PDF, not the file", async () => {
    const { model } = await read("sun-dec-slab");
    const sent = promptText(model);
    expect(sent).toContain("Scheme Code SUN-DEC-SLAB");
    expect(sent).not.toContain('"type":"file"');
  });

  it("sends the file of a photo and asks for a transcript", async () => {
    const { model } = await read("kir-dw-q4");
    expect(promptText(model)).toContain('"type":"file"');
  });
});

describe("a model that gets it wrong", () => {
  it("rejects a quote that is not in the circular", async () => {
    const answer = modelAnswer("sun-dec-slab") as Record<string, { quote: string }>;
    answer.validTo = { ...answer.validTo, quote: "valid till the end of December 2026" };
    const { res } = await read("sun-dec-slab", answer);
    if (!res.ok) throw new Error("extraction failed");
    expect(res.data.draft.fields.validTo).toMatchObject({ status: "unverified", problem: "quote_not_found" });
    expect(confirmBlockers(res.data.draft)).toContainEqual({ code: "unverified", key: "validTo" });
  });

  it("rejects a value the real quote does not state", async () => {
    const answer = modelAnswer("sun-dec-slab") as Record<string, { value: unknown }>;
    answer.validTo = { ...answer.validTo, value: "2026-12-30" };
    const { res } = await read("sun-dec-slab", answer);
    if (!res.ok) throw new Error("extraction failed");
    expect(res.data.draft.fields.validTo).toMatchObject({ status: "unverified", problem: "value_not_in_quote" });
  });

  it("rejects slab amounts the quote does not contain", async () => {
    const answer = modelAnswer("sun-dec-slab") as Record<string, { value: { minRupees: number; percent: number }[] }>;
    answer.slabs = { ...answer.slabs, value: [{ minRupees: 40000, percent: 2 }, { minRupees: 100000, percent: 3 }] };
    const { res } = await read("sun-dec-slab", answer);
    if (!res.ok) throw new Error("extraction failed");
    expect(res.data.draft.fields.slabs?.status).toBe("unverified");
  });

  it("does not trust a photo reading with no transcript", async () => {
    const { res } = await read("kir-dw-q4", modelAnswer("kir-dw-q4", false));
    if (!res.ok) throw new Error("extraction failed");
    expect(res.data.draft.fields.percent).toMatchObject({ status: "unverified", problem: "no_text" });
  });

  it("keeps what parses when one field is junk", () => {
    const answer = modelAnswer("sun-dec-slab") as Record<string, unknown>;
    answer.validFrom = { value: "next Tuesday", quote: "1 December 2026", page: 1 };
    const reading = normaliseReading(answer);
    expect(reading.fields.validFrom).toBeUndefined();
    expect(reading.fields.schemeCode?.value).toBe("SUN-DEC-SLAB");
  });

  it("ignores fields a scheme type cannot have", () => {
    const answer = modelAnswer("sun-dec-slab") as Record<string, unknown>;
    answer.buyQty = { value: 10, quote: "every 10 packs", page: 1 };
    expect(normaliseReading(answer).fields.buyQty).toBeUndefined();
  });

  it("clearing a required field blocks confirmation", async () => {
    const { res } = await read("sun-dec-slab");
    if (!res.ok) throw new Error("extraction failed");
    const cleared = clearField(res.data.draft, "slabs");
    expect(confirmBlockers(cleared)).toContainEqual({ code: "missing", key: "slabs" });
  });
});

describe("failing closed", () => {
  const c = circular("sun-dec-slab");
  const input = { bytes: c.bytes, contentType: c.contentType };

  it("reports a model error", async () => {
    const res = await extractCircular(input, { model: scriptedModel(permanentError()), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "model_failed" } });
  });

  it("reports output that is not a JSON object", async () => {
    const res = await extractCircular(input, { model: scriptedModel("not json at all"), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "invalid_output" } });
  });

  it("times out", async () => {
    const res = await extractCircular(input, { model: hangingModel(), timeoutMs: 40, ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "timeout" } });
  });

  it("refuses a file that is not a PDF or image", async () => {
    const res = await extractCircular({ bytes: new TextEncoder().encode("hello"), contentType: "application/pdf" }, { model: scriptedModel({}), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "unreadable_document" } });
  });

  it("refuses a type that is not allowed", async () => {
    const res = await extractCircular({ bytes: c.bytes, contentType: "text/html" }, { model: scriptedModel({}), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "unreadable_document" } });
  });

  it("makes no call when no model is configured", async () => {
    const before = { r: process.env.BEDROCK_REGION, m: process.env.BEDROCK_MODEL_ID, c: process.env.BEDROCK_CIRCULAR_MODEL_ID };
    delete process.env.BEDROCK_REGION;
    delete process.env.BEDROCK_MODEL_ID;
    delete process.env.BEDROCK_CIRCULAR_MODEL_ID;
    try {
      expect(await extractCircular(input, fast)).toMatchObject({ ok: false, error: { code: "model_failed" } });
    } finally {
      if (before.r) process.env.BEDROCK_REGION = before.r;
      if (before.m) process.env.BEDROCK_MODEL_ID = before.m;
      if (before.c) process.env.BEDROCK_CIRCULAR_MODEL_ID = before.c;
    }
  });
});

describe("buildDraft", () => {
  it("is deterministic for the same reading", () => {
    const c = circular("sun-dec-slab");
    const reading = normaliseReading(modelAnswer("sun-dec-slab"));
    expect(buildDraft(reading, c.document)).toEqual(buildDraft(reading, c.document));
  });
});
