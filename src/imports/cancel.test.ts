import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { skus } from "@/sample/catalogue";

// Checking a file, and cancelling after it, must leave no records. The actions are run for real
// with the database and tenancy replaced by recorders, and every write is looked for.

const calls: string[] = [];
const saveImport = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/tenancy", () => ({ requireTenant: async () => ({ user: { id: "u1" }, tenant: { id: "t1", name: "T" } }) }));
vi.mock("@/lib/db", () => {
  // Any call on the client, however nested, is recorded by name.
  const recorder = (path: string): unknown =>
    new Proxy(() => undefined, {
      get: (_t, prop) => (prop === "then" ? undefined : recorder(`${path}.${String(prop)}`)),
      apply: () => {
        calls.push(path);
        return recorder(path);
      },
    });
  return { userClient: async () => recorder("db") };
});
vi.mock("@/imports/store", () => ({
  loadCatalogueSkus: async () => skus.map((s) => ({ id: s.id, name: s.name, code: s.id, brandId: s.brandId })),
  loadSavedMapping: async () => null,
  saveImport: (...args: unknown[]) => saveImport(...args),
}));
vi.mock("@/lib/ai/quota", () => ({ consumeAiRun: vi.fn() }));
vi.mock("@/lib/ai/log", () => ({ logAiCall: vi.fn() }));

beforeEach(() => {
  calls.length = 0;
  saveImport.mockReset();
});

const form = (file: File, intent: string) => {
  const f = new FormData();
  f.set("file", file);
  f.set("intent", intent);
  return f;
};

describe("the item master check", () => {
  it("reads the file and writes nothing", async () => {
    const { importItemMaster } = await import("@/app/(workspace)/catalogue/actions");
    const csv = readFileSync("public/samples/item-master.csv", "utf8");
    const res = await importItemMaster(null, form(new File([csv], "items.csv", { type: "text/csv" }), "check"));
    expect(res?.preview?.itemCount).toBeGreaterThan(0);
    expect(res?.imported).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("an import does write, so the check above proves something", async () => {
    const { importItemMaster } = await import("@/app/(workspace)/catalogue/actions");
    const csv = "Item Code,Item Name,Brand,Pack Size,Unit,MRP\nA1,Thing 50 g,B,50,g,10.00\n";
    await importItemMaster(null, form(new File([csv], "items.csv", { type: "text/csv" }), "import"));
    expect(calls.some((c) => c.endsWith("upsert"))).toBe(true);
  });
});

describe("the sales register check", () => {
  it("analyses the file without saving it", async () => {
    const { registerAction } = await import("@/app/(workspace)/invoices/actions");
    const bytes = readFileSync("samples/sales-register-oct-nov.csv");
    const res = await registerAction(null, form(new File([bytes], "register.csv", { type: "text/csv" }), "check"));
    expect(res?.summary?.lineCount).toBeGreaterThan(0);
    expect(res?.imported).toBeUndefined();
    expect(saveImport).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("saves only on the import intent", async () => {
    saveImport.mockResolvedValue({ ok: true, newVouchers: 1, existingVouchers: 0, newLines: 1 });
    const { registerAction } = await import("@/app/(workspace)/invoices/actions");
    const bytes = readFileSync("samples/sales-register-oct-nov.csv");
    const res = await registerAction(null, form(new File([bytes], "register.csv", { type: "text/csv" }), "import"));
    if (res?.summary?.ready) expect(saveImport).toHaveBeenCalledTimes(1);
    else expect(saveImport).not.toHaveBeenCalled();
  });
});
