import ExcelJS from "exceljs";
import type { InvoiceLine } from "@/engine";
import { retailers, skuById, skus, brands } from "./catalogue";

const retailerName = new Map(retailers.map((r) => [r.id, r.name]));
const rupees = (paise: number) => (paise / 100).toFixed(2);
const ddmmyyyy = (iso: string) => `${iso.slice(8)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const csv = (rows: (string | number)[][]) => `${rows.map((r) => r.map(csvCell).join(",")).join("\n")}\n`;

export function itemMasterCsv(): string {
  const brandName = new Map(brands.map((b) => [b.id, b.name]));
  return csv([
    ["Item Code", "Item Name", "Brand", "Pack Size", "Unit", "MRP"],
    ...skus.map((s) => [s.id, s.name, brandName.get(s.brandId)!, s.packSize, s.unit, rupees(s.casePaise * 1.18)]),
  ]);
}

// Layout A: the CSV a Tally sales register export gives, one row per stock item.
export const LAYOUT_A_HEADER = [
  "Date", "Particulars", "Voucher Type", "Voucher No.", "Stock Item", "Qty", "Free Qty", "Rate", "Gross Amount", "Discount", "GST Amount",
];

export function layoutACsv(lines: readonly InvoiceLine[]): string {
  return csv([
    LAYOUT_A_HEADER,
    ...lines.map((l) => [
      ddmmyyyy(l.date),
      retailerName.get(l.retailerId)!,
      "Sales",
      l.voucherNo,
      skuById.get(l.skuId)!.tallyName,
      l.quantity,
      l.freeQuantity,
      rupees(l.ratePaise),
      rupees(l.grossPaise),
      rupees(l.discountGivenPaise),
      rupees(l.gstPaise),
    ]),
  ]);
}

// Layout B: an Excel export with title rows above the header, other column names, real dates,
// and no gross column (it is quantity times rate).
export const LAYOUT_B_HEADER = [
  "Voucher Date", "Voucher Number", "Buyer Name", "Item", "Billed Qty", "Bonus Qty", "Rate (per unit)", "Scheme Disc", "GST",
];

export async function layoutBXlsx(lines: readonly InvoiceLine[], title: string): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Sales Register");
  sheet.addRow(["Shree Ganesh Distributors, Nashik"]);
  sheet.addRow([title]);
  sheet.addRow([]);
  sheet.addRow(LAYOUT_B_HEADER).font = { bold: true };
  for (const l of lines) {
    const row = sheet.addRow([
      new Date(`${l.date}T00:00:00Z`),
      l.voucherNo,
      retailerName.get(l.retailerId)!,
      skuById.get(l.skuId)!.tallyName,
      l.quantity,
      l.freeQuantity,
      l.ratePaise / 100,
      l.discountGivenPaise / 100,
      l.gstPaise / 100,
    ]);
    row.getCell(1).numFmt = "dd-mmm-yy";
  }
  sheet.columns.forEach((c) => (c.width = 18));
  return Buffer.from(await book.xlsx.writeBuffer());
}
