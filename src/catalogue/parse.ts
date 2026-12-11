import { parseCsv } from "@/lib/csv";
import { rupeesToPaise } from "@/lib/rupees";

export type ItemRow = {
  code: string;
  name: string;
  brand: string;
  packSize: number;
  unit: "g" | "kg" | "ml" | "l" | "pc";
  mrpPaise: number;
};

export type RowError = { row: number; message: string };

export type ItemMasterParse = { items: ItemRow[]; errors: RowError[] };

const HEADERS = {
  code: ["item code", "code", "sku", "sku code", "item id"],
  name: ["item name", "name", "description", "product", "product name", "item"],
  brand: ["brand", "company", "principal", "manufacturer"],
  packSize: ["pack size", "pack", "size", "net qty", "quantity per pack"],
  unit: ["unit", "uom", "pack unit"],
  mrp: ["mrp", "mrp (rs)", "mrp rs", "price", "list price"],
} as const;

const UNITS: Record<string, ItemRow["unit"]> = {
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g",
  kg: "kg", kgs: "kg",
  ml: "ml",
  l: "l", ltr: "l", lt: "l", litre: "l", liter: "l", litres: "l", liters: "l",
  pc: "pc", pcs: "pc", piece: "pc", pieces: "pc", nos: "pc", no: "pc",
};

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function columnIndex(header: string[], aliases: readonly string[]): number {
  const names = header.map(clean);
  for (const alias of aliases) {
    const at = names.indexOf(alias);
    if (at !== -1) return at;
  }
  return -1;
}

const SIZE_IN_NAME = /(\d+(?:\.\d+)?)\s*(kgs?|gms?|grams?|g|ml|ltr|lt|litres?|liters?|l)\s*$/i;

// Reads an item master CSV. Column names are matched loosely; a row that cannot be read is
// reported with its row number and skipped, so one bad line does not cost the import.
export function parseItemMaster(text: string): ItemMasterParse {
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header) return { items: [], errors: [{ row: 1, message: "The file is empty." }] };

  const at = Object.fromEntries(
    Object.entries(HEADERS).map(([key, aliases]) => [key, columnIndex(header, aliases)]),
  ) as Record<keyof typeof HEADERS, number>;
  const missing = (["code", "name", "brand", "mrp"] as const).filter((k) => at[k] === -1);
  if (missing.length > 0) {
    return {
      items: [],
      errors: [{ row: 1, message: `Missing column: ${missing.map((k) => HEADERS[k][0]).join(", ")}.` }],
    };
  }

  const items: ItemRow[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();

  rows.slice(1).forEach((cells, i) => {
    const row = i + 2;
    const cell = (k: keyof typeof HEADERS) => (at[k] === -1 ? "" : (cells[at[k]] ?? "").trim());
    const fail = (message: string) => errors.push({ row, message });

    const code = cell("code");
    const name = cell("name");
    const brand = cell("brand");
    if (!code || !name || !brand) return fail("Item code, name and brand are all needed.");
    if (seen.has(code)) return fail(`Item code ${code} appears twice.`);

    const mrpPaise = rupeesToPaise(cell("mrp"));
    if (mrpPaise === null) return fail(`MRP "${cell("mrp")}" is not an amount.`);

    let packSize = Number(cell("packSize"));
    let unit = UNITS[cell("unit").toLowerCase()];
    if (!(packSize > 0) || !unit) {
      const fromName = SIZE_IN_NAME.exec(name);
      if (!fromName) return fail("Pack size and unit are missing, and the name does not end in one.");
      packSize = Number(fromName[1]);
      unit = UNITS[fromName[2].toLowerCase()];
    }

    seen.add(code);
    items.push({ code, name, brand, packSize, unit, mrpPaise });
  });

  return { items, errors };
}
