import { describe, expect, it } from "vitest";
import { hangingModel, scriptedModel } from "@/lib/ai/__fixtures__/models";
import { findHeader, missingFields } from "./columns";
import { suggestColumnsWithModel } from "./suggest";

const rows = [
  ["Dt", "Vch #", "Customer Ref", "Goods", "Nos", "Free Nos", "Unit Cost"],
  ["01-10-2026", "INV-1", "Sharma Stores", "RUSK 200G", "2", "0", "1190.00"],
  ["01-10-2026", "INV-1", "Sharma Stores", "MARIE GOLD 100G", "1", "0", "720.00"],
  ["02-10-2026", "INV-2", "Joshi Provision", "RUSK 200G", "4", "0", "1190.00"],
];
const right = { date: 0, voucherNo: 1, retailer: 2, item: 3, qty: 4, freeQty: 5, rate: 6, gross: null, discount: null, gst: null, voucherType: null };
const fast = { backoffMs: 0 };

describe("suggestColumnsWithModel", () => {
  it("the built-in names do not recognise this layout", () => {
    expect(findHeader(rows)).toBeNull();
  });

  it("accepts a mapping that reads the first rows cleanly", async () => {
    const res = await suggestColumnsWithModel(rows, 0, { model: scriptedModel(right), ...fast });
    expect(res).toEqual({ ok: true, data: right });
    if (res.ok) expect(missingFields(res.data)).toEqual([]);
  });

  it("rejects columns that do not exist", async () => {
    const res = await suggestColumnsWithModel(rows, 0, { model: scriptedModel({ ...right, rate: 12 }), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "invalid_output" } });
  });

  it("rejects one column used twice", async () => {
    const res = await suggestColumnsWithModel(rows, 0, { model: scriptedModel({ ...right, freeQty: 4 }), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "invalid_output" } });
  });

  it("rejects a mapping under which the rows do not read", async () => {
    const res = await suggestColumnsWithModel(rows, 0, { model: scriptedModel({ ...right, qty: 3, item: 4 }), ...fast });
    expect(res).toMatchObject({ ok: false, error: { code: "invalid_output" } });
  });

  it("fails closed on a timeout and with no model configured", async () => {
    expect(await suggestColumnsWithModel(rows, 0, { model: hangingModel(), timeoutMs: 40, ...fast })).toMatchObject({ ok: false, error: { code: "timeout" } });
    const keep = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      expect(await suggestColumnsWithModel(rows, 0, fast)).toMatchObject({ ok: false, error: { code: "model_failed" } });
    } finally {
      if (keep) process.env.OPENROUTER_API_KEY = keep;
    }
  });
});
