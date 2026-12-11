import ExcelJS from "exceljs";
import { parseCsv } from "@/lib/csv";

// A sales register export as rows of text. The first worksheet of an Excel file, or a CSV.
// Dates in Excel cells come out as YYYY-MM-DD, numbers with at most two decimals.

export const MAX_ROWS = 20_000;

export class SheetError extends Error {}

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return num(value);
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value.trim();
  if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
  if ("richText" in value) return value.richText.map((r) => r.text).join("").trim();
  if ("text" in value) return String(value.text).trim();
  return "";
}

const isXlsx = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

export async function readSheet(bytes: Uint8Array, fileName: string): Promise<string[][]> {
  let rows: string[][];
  if (isXlsx(bytes) || /\.xlsx$/i.test(fileName)) {
    const book = new ExcelJS.Workbook();
    try {
      await book.xlsx.load(bytes as unknown as ArrayBuffer);
    } catch {
      throw new SheetError("That Excel file could not be opened. Save it as .xlsx or CSV and try again.");
    }
    const sheet = book.worksheets[0];
    if (!sheet) throw new SheetError("That Excel file has no sheets.");
    rows = [];
    sheet.eachRow({ includeEmpty: true }, (row) => {
      const cells = (row.values as ExcelJS.CellValue[]).slice(1).map(cellText);
      rows.push(cells);
    });
  } else {
    rows = parseCsv(new TextDecoder("utf-8").decode(bytes));
  }
  if (rows.length > MAX_ROWS) throw new SheetError(`That file has more than ${MAX_ROWS.toLocaleString("en-IN")} rows. Import it in parts.`);
  return rows;
}
