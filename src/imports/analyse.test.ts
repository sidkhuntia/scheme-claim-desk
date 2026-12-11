import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skus } from "@/sample/catalogue";
import { buildSample } from "@/sample/invoices";
import { analyse } from "./analyse";
import { layoutSignature } from "./columns";

const catalogue = skus.map((s) => ({ id: s.id, name: s.name, code: s.id, brandId: s.brandId }));
const file = (path: string) => ({ bytes: new Uint8Array(readFileSync(path)), fileName: path, catalogue });
const sample = buildSample();

describe("analyse", () => {
  it("is ready for each sample register and reads every line", async () => {
    const a = await analyse(file("samples/sales-register-oct-nov.csv"));
    const b = await analyse(file("samples/sales-register-dec.xlsx"));
    if (!a.ok || !b.ok) throw new Error("not read");
    expect(a.ready && b.ready).toBe(true);
    expect(a.mappingSource).toBe("suggested");
    expect(a.lines.length + b.lines.length).toBe(sample.history.length);
  });

  it("uses a mapping saved for the layout before the built-in names", async () => {
    const f = file("samples/daily-check-28-dec.csv");
    const first = await analyse(f);
    if (!first.ok) throw new Error("not read");
    const saved = { ...first.mapping, discount: null };
    const again = await analyse({ ...f, saved: (sig) => (sig === layoutSignature(first.header) ? saved : null) });
    if (!again.ok) throw new Error("not read");
    expect(again.mappingSource).toBe("saved");
    expect(again.lines.every((l) => l.discountGivenPaise === 0)).toBe(true);
  });

  it("prefers the mapping the person chose", async () => {
    const f = file("samples/daily-check-28-dec.csv");
    const first = await analyse(f);
    if (!first.ok) throw new Error("not read");
    const chosen = { ...first.mapping, qty: first.mapping.freeQty };
    const again = await analyse({ ...f, chosen });
    if (!again.ok) throw new Error("not read");
    expect(again.mappingSource).toBe("chosen");
    expect(again.issues).toEqual([]);
    expect(again.lines.every((l) => l.quantity === 0)).toBe(true);
  });

  it("lists stock items that are not in the catalogue, with how many lines they hold", async () => {
    const a = await analyse({ ...file("samples/daily-check-28-dec.csv"), catalogue: catalogue.filter((c) => !c.name.includes("Marie Gold")) });
    if (!a.ok) throw new Error("not read");
    expect(a.ready).toBe(false);
    expect(a.unmatched.map((u) => u.name)).toContain("MARIE GOLD 100G");
    expect(a.unmatched[0].lines).toBeGreaterThan(0);
  });

  it("asks for the missing columns when the layout is unfamiliar", async () => {
    const csv = "Dt,Vch,Who,Goods,Nos\n01-10-2026,I1,A,RUSK 200G,1\n";
    const a = await analyse({ bytes: new TextEncoder().encode(csv), fileName: "x.csv", catalogue });
    if (!a.ok) throw new Error("not read");
    expect(a.ready).toBe(false);
    expect(a.mappingProblem).toContain("Choose a column");
  });

  it("refuses a file that is not a register or not a spreadsheet", async () => {
    expect(await analyse({ bytes: new TextEncoder().encode("hello"), fileName: "x.csv", catalogue })).toMatchObject({ ok: false });
    expect(await analyse({ bytes: new Uint8Array([0x50, 0x4b, 1, 2, 3]), fileName: "x.xlsx", catalogue })).toMatchObject({ ok: false });
  });
});
