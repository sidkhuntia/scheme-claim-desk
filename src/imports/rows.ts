import { isIstDate, type IstDate } from "@/engine";
import { rupeesToPaise } from "@/lib/rupees";
import type { ColumnMapping } from "./columns";

export type ParsedLine = {
  voucherNo: string;
  lineNo: number;
  date: IstDate;
  retailerName: string;
  itemName: string;
  quantity: number;
  freeQuantity: number;
  ratePaise: number;
  grossPaise: number;
  gstPaise: number;
  discountGivenPaise: number;
};

// `row` is the row's number in the file, counting from 1, as a person sees it in Excel.
export type RowIssue = { row: number; message: string };

export type ParsedRows = { lines: ParsedLine[]; issues: RowIssue[]; warnings: RowIssue[]; skippedVouchers: number };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

// Indian exports write the day first. Returns null for anything that is not a real date.
export function parseDate(input: string): IstDate | null {
  const text = input.trim();
  let y: number, m: number, d: number;
  let hit: RegExpExecArray | null;
  if ((hit = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(text))) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(text))) {
    [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
    if (hit[3].length === 2) y += 2000;
  } else if ((hit = /^(\d{1,2})[-/. ]([A-Za-z]{3})[a-z]*[-/. ,]+(\d{2}|\d{4})$/.exec(text))) {
    d = Number(hit[1]);
    m = MONTHS.indexOf(hit[2].toLowerCase()) + 1;
    y = Number(hit[3]) + (hit[3].length === 2 ? 2000 : 0);
    if (m === 0) return null;
  } else return null;
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return isIstDate(iso) ? iso : null;
}

function wholeNumber(text: string): number | null {
  const t = text.replace(/,/g, "").trim();
  return /^\d+(\.0+)?$/.test(t) ? Number(t.split(".")[0]) : null;
}

const NOT_A_SALE = /credit|return|debit|receipt|journal|purchase/i;

export function parseRows(rows: readonly string[][], headerIndex: number, mapping: ColumnMapping): ParsedRows {
  const lines: ParsedLine[] = [];
  const issues: RowIssue[] = [];
  const warnings: RowIssue[] = [];
  const lineNo = new Map<string, number>();
  const skipped = new Set<string>();
  const vouchers = new Map<string, { date: string; retailerName: string }>();

  const cell = (row: readonly string[], f: keyof ColumnMapping) => (mapping[f] === null ? "" : (row[mapping[f]!] ?? "").trim());

  rows.slice(headerIndex + 1).forEach((cells, i) => {
    const row = headerIndex + 2 + i;
    const dateText = cell(cells, "date");
    const voucherNo = cell(cells, "voucherNo");
    // blank rows and totals rows carry neither a date nor a voucher number
    if (!dateText && !voucherNo) return;

    const type = cell(cells, "voucherType");
    if (type && NOT_A_SALE.test(type)) {
      skipped.add(voucherNo || `row ${row}`);
      return;
    }

    const problems: string[] = [];
    const date = parseDate(dateText);
    if (!date) problems.push(`the date "${dateText}" is not a date`);
    if (!voucherNo) problems.push("the voucher number is empty");
    const retailerName = cell(cells, "retailer");
    if (!retailerName) problems.push("the retailer is empty");
    const itemName = cell(cells, "item");
    if (!itemName) problems.push("the stock item is empty");
    const quantity = wholeNumber(cell(cells, "qty"));
    if (quantity === null) problems.push(`the quantity "${cell(cells, "qty")}" is not a whole number`);
    const freeText = cell(cells, "freeQty");
    const freeQuantity = freeText === "" ? 0 : wholeNumber(freeText);
    if (freeQuantity === null) problems.push(`the free quantity "${freeText}" is not a whole number`);
    const ratePaise = rupeesToPaise(cell(cells, "rate"));
    if (ratePaise === null) problems.push(`the rate "${cell(cells, "rate")}" is not an amount`);

    const money = (f: "gross" | "discount" | "gst") => {
      const text = cell(cells, f);
      if (text === "") return 0;
      const paise = rupeesToPaise(text);
      if (paise === null) problems.push(`the ${f === "gst" ? "GST" : f} "${text}" is not an amount`);
      return paise;
    };
    const discountGivenPaise = money("discount");
    const gstPaise = money("gst");
    const grossText = cell(cells, "gross");
    const gross = grossText === "" ? null : money("gross");

    if (problems.length > 0 || date === null || quantity === null || freeQuantity === null || ratePaise === null || discountGivenPaise === null || gstPaise === null) {
      issues.push({ row, message: `Row ${row}: ${problems.join("; ")}.` });
      return;
    }

    const first = vouchers.get(voucherNo);
    if (first && (first.date !== date || first.retailerName !== retailerName)) {
      issues.push({ row, message: `Row ${row}: voucher ${voucherNo} already has a different date or retailer on an earlier row.` });
      return;
    }
    vouchers.set(voucherNo, { date, retailerName });

    const worked = quantity * ratePaise;
    if (gross !== null && gross !== null && Math.abs(gross - worked) > 100) {
      warnings.push({ row, message: `Row ${row}: gross amount differs from quantity times rate.` });
    }
    const n = (lineNo.get(voucherNo) ?? 0) + 1;
    lineNo.set(voucherNo, n);
    lines.push({
      voucherNo,
      lineNo: n,
      date,
      retailerName,
      itemName,
      quantity,
      freeQuantity,
      ratePaise,
      grossPaise: gross ?? worked,
      gstPaise,
      discountGivenPaise,
    });
  });

  return { lines, issues, warnings, skippedVouchers: skipped.size };
}
