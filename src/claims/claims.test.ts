import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseCsv } from "@/lib/csv";
import { deadlineState, deadlineText } from "./deadline";
import { figures, statusAfterPayment } from "./figures";
import { retailerTotals, supportCsv, supportXlsx, type SupportLine } from "./support";

describe("deadlines", () => {
  it("counts the last day as still open", () => {
    expect(deadlineState("2026-12-20", "draft", "2026-12-20")).toEqual({ kind: "soon", days: 0 });
    expect(deadlineText({ kind: "soon", days: 0 })).toBe("Last day to file is today");
  });
  it("warns within two weeks and is quiet before that", () => {
    expect(deadlineState("2026-12-26", "draft", "2026-12-12")).toEqual({ kind: "soon", days: 14 });
    expect(deadlineState("2026-12-27", "draft", "2026-12-12")).toEqual({ kind: "ok", days: 15 });
  });
  it("says how long ago a deadline passed", () => {
    const s = deadlineState("2026-12-10", "draft", "2026-12-12");
    expect(s).toEqual({ kind: "passed", days: 2 });
    expect(deadlineText(s)).toBe("Deadline passed 2 days ago");
  });
  it("is not a concern once the claim is filed, or when no deadline was given", () => {
    expect(deadlineState("2026-12-10", "filed", "2026-12-12")).toEqual({ kind: "none" });
    expect(deadlineState(null, "draft", "2026-12-12")).toEqual({ kind: "none" });
  });
  it("crosses a month and a year end", () => {
    expect(deadlineState("2027-01-15", "draft", "2026-12-28")).toEqual({ kind: "ok", days: 18 });
  });
});

describe("dashboard figures", () => {
  const results = [
    { invoiceLineId: "l1", brandId: "sun", claimablePaise: 1000 },
    { invoiceLineId: "l2", brandId: "sun", claimablePaise: 2000 },
    { invoiceLineId: "l3", brandId: "kir", claimablePaise: 500 },
    { invoiceLineId: "l4", brandId: "kir", claimablePaise: 0 },
  ];

  it("counts what is owed and what is not in a filed claim yet", () => {
    const { total, byBrand } = figures({ results, filedLineIds: new Set(["l1"]), claims: [] });
    expect(total).toMatchObject({ owed: 3500, notYetClaimed: 2500, claimed: 0 });
    expect(byBrand.get("sun")).toMatchObject({ owed: 3000, notYetClaimed: 2000 });
  });

  it("does not count a draft as claimed", () => {
    const { total } = figures({ results, filedLineIds: new Set(), claims: [{ brandId: "sun", status: "draft", totalPaise: 3000, settledPaise: 0 }] });
    expect(total).toMatchObject({ claimed: 0, notYetClaimed: 3500 });
  });

  it("reports settled and short paid from claims that were paid", () => {
    const { total, byBrand } = figures({
      results,
      filedLineIds: new Set(["l1", "l2"]),
      claims: [
        { brandId: "sun", status: "part_settled", totalPaise: 3000, settledPaise: 2400 },
        { brandId: "kir", status: "disputed", totalPaise: 500, settledPaise: 0 },
      ],
    });
    expect(byBrand.get("sun")).toMatchObject({ claimed: 3000, settled: 2400, shortPaid: 600, notYetClaimed: 0 });
    expect(total).toMatchObject({ claimed: 3500, settled: 2400, shortPaid: 600, notYetClaimed: 500 });
  });

  it("derives the status from a payment", () => {
    expect(statusAfterPayment(3000, 0)).toBe("filed");
    expect(statusAfterPayment(3000, 2400)).toBe("part_settled");
    expect(statusAfterPayment(3000, 3000)).toBe("settled");
    expect(statusAfterPayment(3000, 3100)).toBe("settled");
  });
});

describe("support sheet", () => {
  const line = (over: Partial<SupportLine>): SupportLine => ({
    retailer: "Sharma Stores",
    voucherNo: "INV-1",
    date: "2026-12-03",
    item: "Marie Gold 250 g",
    quantity: 4,
    grossPaise: 100_000,
    discountGivenPaise: 3_000,
    amountPaise: 3_000,
    clauseQuote: 'Rs 50,000 and above 3%, "net value"',
    clausePage: 1,
    ...over,
  });
  const lines = [line({}), line({ voucherNo: "INV-2", amountPaise: 1_250 }), line({ retailer: "Aher Super Mart", voucherNo: "INV-3", amountPaise: 500 })];

  it("groups by retailer with correct totals", () => {
    expect(retailerTotals(lines)).toEqual([
      { retailer: "Aher Super Mart", invoices: 1, lines: 1, amountPaise: 500 },
      { retailer: "Sharma Stores", invoices: 2, lines: 2, amountPaise: 4_250 },
    ]);
  });

  it("writes a CSV that sums to the claim and quotes awkward text", () => {
    const csv = supportCsv(lines);
    const rows = csv.trim().split("\r\n");
    expect(rows).toHaveLength(5);
    expect(rows[1].startsWith("Aher Super Mart,INV-3")).toBe(true);
    expect(rows[2]).toContain('"Rs 50,000 and above 3%, ""net value"""');
    expect(rows.at(-1)).toBe("Total,,,,,,,47.50,,");
  });

  it("keeps register text from running as a formula in a spreadsheet", () => {
    const csv = supportCsv([line({ retailer: "=cmd|' /C calc'!A0", voucherNo: "+1", item: "@SUM(1)", clauseQuote: "-2+3", amountPaise: -250 })]);
    const [, row, total] = parseCsv(csv);
    expect(row.slice(0, 2)).toEqual(["'=cmd|' /C calc'!A0", "'+1"]);
    expect(row[3]).toBe("'@SUM(1)");
    expect(row[8]).toBe("'-2+3");
    expect(row[7]).toBe("-2.50");
    expect(total[7]).toBe("-2.50");
    for (const cell of [row[0], row[1], row[3], row[8]]) expect(cell).toMatch(/^'/);
  });

  it("writes an Excel file with a retailer sheet and the lines", async () => {
    const bytes = await supportXlsx(lines, { distributor: "Test Distributors", brand: "Sunrise", scheme: "SUN-DEC-SLAB", month: "Dec 2026" });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes.buffer as ArrayBuffer);
    expect(book.worksheets.map((w) => w.name)).toEqual(["By retailer", "Invoice lines"]);
    const summary = book.getWorksheet("By retailer")!;
    expect(summary.getRow(5).values).toEqual([undefined, "Aher Super Mart", 1, 1, 5]);
    expect(summary.getRow(7).getCell(4).value).toBe(47.5);
    expect(book.getWorksheet("Invoice lines")!.rowCount).toBe(4);
  });
});
