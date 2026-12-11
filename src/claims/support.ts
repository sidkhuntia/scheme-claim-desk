import ExcelJS from "exceljs";
import { formatDate } from "@/lib/format";

export type SupportLine = {
  retailer: string;
  voucherNo: string;
  date: string;
  item: string;
  quantity: number;
  grossPaise: number;
  discountGivenPaise: number;
  amountPaise: number;
  clauseQuote: string | null;
  clausePage: number | null;
};

export type RetailerTotal = { retailer: string; invoices: number; lines: number; amountPaise: number };

const byText = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

export function sortLines(lines: readonly SupportLine[]): SupportLine[] {
  return lines.toSorted((a, b) => byText(a.retailer, b.retailer) || a.date.localeCompare(b.date) || byText(a.voucherNo, b.voucherNo) || byText(a.item, b.item));
}

export function retailerTotals(lines: readonly SupportLine[]): RetailerTotal[] {
  const groups = Map.groupBy(lines, (l) => l.retailer);
  return [...groups.entries()]
    .map(([retailer, ls]) => ({
      retailer,
      invoices: new Set(ls.map((l) => l.voucherNo)).size,
      lines: ls.length,
      amountPaise: ls.reduce((n, l) => n + l.amountPaise, 0),
    }))
    .sort((a, b) => byText(a.retailer, b.retailer));
}

export const rupees = (paise: number) => (paise / 100).toFixed(2);

const cell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

const HEAD = ["Retailer", "Invoice", "Date", "Item", "Qty", "Invoice value (Rs)", "Discount given (Rs)", "Claim amount (Rs)", "Scheme clause", "Clause page"];

export function supportCsv(lines: readonly SupportLine[]): string {
  const rows = sortLines(lines).map((l) => [
    l.retailer,
    l.voucherNo,
    l.date,
    l.item,
    String(l.quantity),
    rupees(l.grossPaise),
    rupees(l.discountGivenPaise),
    rupees(l.amountPaise),
    l.clauseQuote ?? "",
    l.clausePage === null ? "" : String(l.clausePage),
  ]);
  const total = lines.reduce((n, l) => n + l.amountPaise, 0);
  rows.push(["Total", "", "", "", "", "", "", rupees(total), "", ""]);
  return `${[HEAD, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

export type SupportMeta = { distributor: string; brand: string; scheme: string; month: string };

export async function supportXlsx(lines: readonly SupportLine[], meta: SupportMeta): Promise<Uint8Array> {
  const book = new ExcelJS.Workbook();
  const money = '#,##0.00';

  const summary = book.addWorksheet("By retailer");
  summary.addRow([`${meta.brand} ${meta.scheme}, ${meta.month}`]).font = { bold: true };
  summary.addRow([`Claim by ${meta.distributor}`]);
  summary.addRow([]);
  summary.addRow(["Retailer", "Invoices", "Lines", "Claim amount (Rs)"]).font = { bold: true };
  const totals = retailerTotals(lines);
  for (const t of totals) summary.addRow([t.retailer, t.invoices, t.lines, t.amountPaise / 100]);
  const sum = summary.addRow(["Total", totals.reduce((n, t) => n + t.invoices, 0), totals.reduce((n, t) => n + t.lines, 0), totals.reduce((n, t) => n + t.amountPaise, 0) / 100]);
  sum.font = { bold: true };
  summary.getColumn(4).numFmt = money;
  summary.columns = [{ width: 34 }, { width: 10 }, { width: 8 }, { width: 20 }];

  const detail = book.addWorksheet("Invoice lines");
  detail.addRow(HEAD).font = { bold: true };
  for (const l of sortLines(lines)) {
    detail.addRow([l.retailer, l.voucherNo, formatDate(l.date), l.item, l.quantity, l.grossPaise / 100, l.discountGivenPaise / 100, l.amountPaise / 100, l.clauseQuote ?? "", l.clausePage ?? ""]);
  }
  for (const col of [6, 7, 8]) detail.getColumn(col).numFmt = money;
  detail.columns = [{ width: 30 }, { width: 12 }, { width: 14 }, { width: 32 }, { width: 6 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 50 }, { width: 11 }];
  detail.views = [{ state: "frozen", ySplit: 1 }];

  return new Uint8Array(await book.xlsx.writeBuffer());
}
