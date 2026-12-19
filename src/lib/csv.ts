// RFC 4180 CSV: quoted fields, doubled quotes, commas and line breaks inside quotes, CRLF, a BOM.
// Blank lines are skipped.
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") endCell();
    else if (ch === "\n") endRow();
    else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

export type CsvCell = string | number | null | undefined;

// A spreadsheet reads a cell that starts with = + - @ (after any leading whitespace), or with a
// tab or carriage return, as a formula. Text like that gets a leading apostrophe so it stays text.
const FORMULA = /^\s*[=+\-@]|^[\t\r]/;
// Amounts the program wrote ("-153.60") are numbers, not formulas, and keep their sign.
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function guardFormula(text: string): string {
  return FORMULA.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
}

export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  const text = guardFormula(typeof value === "number" ? String(value) : value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// Every CSV the app hands out goes through here, so no export can carry a live formula.
export function toCsv(rows: readonly (readonly CsvCell[])[], eol: "\r\n" | "\n" = "\r\n"): string {
  return `${rows.map((r) => r.map(csvCell).join(",")).join(eol)}${eol}`;
}
