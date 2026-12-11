import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lineKey, type InvoiceLine } from "@/engine";
import { retailerByName, skuById, skus } from "@/sample/catalogue";
import { buildSample } from "@/sample/invoices";
import { findHeader, layoutSignature, missingFields, suggestMapping, validateMapping } from "./columns";
import { resolveItems } from "./items";
import { parseDate, parseRows } from "./rows";
import { readSheet } from "./sheet";

const sample = buildSample();
const catalogue = skus.map((s) => ({ id: s.id, name: s.name, code: s.id }));

async function load(file: string) {
  const bytes = new Uint8Array(readFileSync(file));
  const rows = await readSheet(bytes, file);
  const header = findHeader(rows);
  if (!header) throw new Error("no header");
  return { rows, ...header, parsed: parseRows(rows, header.index, header.mapping) };
}

function toInvoiceLines(parsed: ReturnType<typeof parseRows>): InvoiceLine[] {
  const match = resolveItems(parsed.lines.map((l) => l.itemName), catalogue);
  return parsed.lines.map((l) => {
    const m = match.get(l.itemName)!;
    if (!m.skuId) throw new Error(`unmatched ${l.itemName}`);
    return {
      voucherNo: l.voucherNo,
      lineNo: l.lineNo,
      date: l.date,
      retailerId: retailerByName.get(l.retailerName)!.id,
      skuId: m.skuId,
      brandId: skuById.get(m.skuId)!.brandId,
      quantity: l.quantity,
      freeQuantity: l.freeQuantity,
      ratePaise: l.ratePaise,
      grossPaise: l.grossPaise,
      gstPaise: l.gstPaise,
      discountGivenPaise: l.discountGivenPaise,
    };
  });
}

describe("the sample sales registers", () => {
  it("layout A (CSV) is recognised and has every column", async () => {
    const a = await load("samples/sales-register-oct-nov.csv");
    expect(a.index).toBe(0);
    expect(missingFields(a.mapping)).toEqual([]);
    expect(a.mapping.gross).not.toBeNull();
    expect(a.parsed.issues).toEqual([]);
  });

  it("layout B (Excel, title rows, other names, no gross column) is recognised", async () => {
    const b = await load("samples/sales-register-dec.xlsx");
    expect(b.index).toBe(3);
    expect(missingFields(b.mapping)).toEqual([]);
    expect(b.mapping.gross).toBeNull();
    expect(b.parsed.issues).toEqual([]);
    expect(b.parsed.warnings).toEqual([]);
  });

  it("both layouts together read back exactly the generated history", async () => {
    const lines = [
      ...toInvoiceLines((await load("samples/sales-register-oct-nov.csv")).parsed),
      ...toInvoiceLines((await load("samples/sales-register-dec.xlsx")).parsed),
    ];
    expect(lines).toHaveLength(sample.history.length);
    const wanted = new Map(sample.history.map((l) => [lineKey(l), l]));
    for (const l of lines) expect(l, lineKey(l)).toEqual(wanted.get(lineKey(l)));
  });

  it("the daily file reads back exactly today's invoices", async () => {
    const lines = toInvoiceLines((await load("samples/daily-check-28-dec.csv")).parsed);
    expect(lines).toEqual(sample.daily);
  });

  it("every stock item name in the registers resolves to exactly one catalogue item", async () => {
    const parsed = (await load("samples/sales-register-oct-nov.csv")).parsed;
    const match = resolveItems(parsed.lines.map((l) => l.itemName), catalogue);
    expect([...match.values()].filter((m) => !m.skuId)).toEqual([]);
    expect(match.size).toBeGreaterThan(30);
  });
});

describe("column mapping", () => {
  it("gives the two layouts different signatures and the same layout the same one", () => {
    const a = ["Date", "Particulars", "Voucher No."];
    expect(layoutSignature(a)).toBe(layoutSignature(["date", "PARTICULARS", "Voucher No"]));
    expect(layoutSignature(a)).not.toBe(layoutSignature(["Voucher Date", "Buyer Name", "Voucher Number"]));
  });

  it("does not use one column for two fields", () => {
    const m = suggestMapping(["Date", "Date", "Voucher No", "Party", "Item", "Qty", "Rate"]);
    expect(m.date).toBe(0);
  });

  it("explains an invalid mapping", () => {
    const m = suggestMapping(["Date", "Voucher No", "Party", "Item", "Qty"]);
    expect(validateMapping(m, 5)).toContain("Rate");
    expect(validateMapping({ ...m, rate: 9 }, 5)).toContain("does not exist");
    expect(validateMapping({ ...m, rate: 4 }, 5)).toContain("same column");
  });

  it("finds no header in a file that is not a register", () => {
    expect(findHeader([["a", "b"], ["1", "2"]])).toBeNull();
  });
});

describe("parseRows", () => {
  const header = ["Date", "Particulars", "Voucher Type", "Voucher No.", "Stock Item", "Qty", "Free Qty", "Rate", "Gross Amount", "Discount", "GST Amount"];
  const mapping = suggestMapping(header);
  const parse = (...rows: string[][]) => parseRows([header, ...rows], 0, mapping);

  it("numbers lines within a voucher and skips credit notes and totals", () => {
    const r = parse(
      ["01-10-2026", "A", "Sales", "INV-1", "X 100G", "2", "0", "100.00", "200.00", "0", "36"],
      ["01-10-2026", "A", "Sales", "INV-1", "Y 100G", "1", "0", "50", "50", "0", "9"],
      ["02-10-2026", "A", "Credit Note", "CN-1", "X 100G", "1", "0", "100", "100", "0", "18"],
      ["", "", "", "", "", "", "", "", "250.00", "", ""],
    );
    expect(r.issues).toEqual([]);
    expect(r.lines.map((l) => `${l.voucherNo}#${l.lineNo}`)).toEqual(["INV-1#1", "INV-1#2"]);
    expect(r.skippedVouchers).toBe(1);
  });

  it("reports every bad value in a row with the row number, and keeps the good rows", () => {
    const r = parse(
      ["31-02-2026", "A", "Sales", "INV-2", "X 100G", "2", "0", "100", "200", "0", "36"],
      ["01-10-2026", "A", "Sales", "INV-3", "X 100G", "two", "0", "1.234", "200", "0", "36"],
      ["01-10-2026", "A", "Sales", "INV-4", "X 100G", "1", "0", "100", "100", "0", "18"],
    );
    expect(r.lines).toHaveLength(1);
    expect(r.issues.map((i) => i.row)).toEqual([2, 3]);
    expect(r.issues[1].message).toContain("quantity");
    expect(r.issues[1].message).toContain("rate");
  });

  it("rejects a voucher whose lines disagree on the date or retailer", () => {
    const r = parse(
      ["01-10-2026", "A", "Sales", "INV-6", "X 100G", "1", "0", "100", "100", "0", "18"],
      ["02-10-2026", "A", "Sales", "INV-6", "Y 100G", "1", "0", "100", "100", "0", "18"],
      ["01-10-2026", "B", "Sales", "INV-6", "Z 100G", "1", "0", "100", "100", "0", "18"],
    );
    expect(r.lines).toHaveLength(1);
    expect(r.issues.map((i) => i.row)).toEqual([3, 4]);
  });

  it("warns when gross is not quantity times rate", () => {
    const r = parse(["01-10-2026", "A", "Sales", "INV-5", "X 100G", "2", "0", "100", "250", "0", "36"]);
    expect(r.lines).toHaveLength(1);
    expect(r.warnings).toHaveLength(1);
  });
});

describe("parseDate", () => {
  it.each([
    ["28-12-2026", "2026-12-28"],
    ["28/12/2026", "2026-12-28"],
    ["28.12.26", "2026-12-28"],
    ["2026-12-28", "2026-12-28"],
    ["5-Dec-26", "2026-12-05"],
    ["5 December 2026", "2026-12-05"],
    ["05-12-2026", "2026-12-05"],
  ])("reads %s", (text, iso) => expect(parseDate(text)).toBe(iso));

  it.each(["", "12-28-2026", "31-04-2026", "soon", "5-Foo-26"])("rejects %j", (text) => expect(parseDate(text)).toBeNull());
});

describe("resolveItems", () => {
  it("does not guess between equally good candidates", () => {
    const twin = [{ id: "1", name: "Rusk 200 g" }, { id: "2", name: "Rusk 200 g" }];
    expect(resolveItems(["RUSK 200G"], twin).get("RUSK 200G")).toEqual({ skuId: null, why: "several" });
  });

  it("reports an item that is not in the catalogue", () => {
    expect(resolveItems(["MYSTERY 1KG"], catalogue).get("MYSTERY 1KG")).toEqual({ skuId: null, why: "none" });
  });

  it("prefers the item with fewest extra words", () => {
    const items = [{ id: "a", name: "Sunrise Rusk 200 g" }, { id: "b", name: "Sunrise Rusk Premium 200 g" }];
    expect(resolveItems(["RUSK 200G"], items).get("RUSK 200G")).toEqual({ skuId: "a" });
  });
});
