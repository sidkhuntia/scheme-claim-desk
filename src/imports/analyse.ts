import type { CatalogueItem } from "@/intake/mapping";
import { FIELDS, findHeader, layoutSignature, validateMapping, type ColumnMapping } from "./columns";
import { resolveItems } from "./items";
import { parseRows, type ParsedLine, type RowIssue } from "./rows";
import { readSheet, SheetError } from "./sheet";

export type CatalogueSku = CatalogueItem & { brandId: string };

export type ResolvedLine = ParsedLine & { skuId: string; brandId: string };

export type UnmatchedItem = { name: string; why: "none" | "several"; lines: number };

export type MappingSource = "saved" | "suggested" | "chosen";

export type Analysis =
  | { ok: false; message: string }
  | {
      ok: true;
      rows: string[][];
      headerIndex: number;
      header: string[];
      signature: string;
      mapping: ColumnMapping;
      mappingSource: MappingSource;
      // null when the mapping is usable; otherwise what the person still has to choose
      mappingProblem: string | null;
      lines: ResolvedLine[];
      issues: RowIssue[];
      warnings: RowIssue[];
      skippedVouchers: number;
      unmatched: UnmatchedItem[];
      // true when the file can be imported or checked as it is
      ready: boolean;
    };

export type AnalyseInput = {
  bytes: Uint8Array;
  fileName: string;
  catalogue: readonly CatalogueSku[];
  // the mapping saved for this layout, if the person confirmed one before
  saved?: (signature: string) => ColumnMapping | null;
  // a mapping the person chose or the model suggested for this file
  chosen?: ColumnMapping;
};

// Reads a register file the whole way short of saving it: finds the header, picks the column
// mapping (the person's choice, else the one saved for this layout, else the built-in names),
// reads every row and matches every stock item to the catalogue.
export async function analyse(input: AnalyseInput): Promise<Analysis> {
  let rows: string[][];
  try {
    rows = await readSheet(input.bytes, input.fileName);
  } catch (e) {
    if (e instanceof SheetError) return { ok: false, message: e.message };
    return { ok: false, message: "That file could not be read." };
  }

  const found = findHeader(rows);
  const headerIndex = found?.index ?? rows.findIndex((r) => r.filter(Boolean).length >= 4);
  if (headerIndex === -1) return { ok: false, message: "That does not look like a sales register: no header row was found." };
  const header = rows[headerIndex];
  const signature = layoutSignature(header);

  let mapping: ColumnMapping;
  let mappingSource: MappingSource;
  const saved = input.saved?.(signature) ?? null;
  if (input.chosen) [mapping, mappingSource] = [input.chosen, "chosen"];
  else if (saved) [mapping, mappingSource] = [saved, "saved"];
  else if (found) [mapping, mappingSource] = [found.mapping, "suggested"];
  else [mapping, mappingSource] = [Object.fromEntries(FIELDS.map((f) => [f, null])) as ColumnMapping, "suggested"];

  const mappingProblem = validateMapping(mapping, header.length);
  const empty = { lines: [], issues: [], warnings: [], skippedVouchers: 0, unmatched: [] };
  const base = { ok: true as const, rows, headerIndex, header, signature, mapping, mappingSource, mappingProblem };
  if (mappingProblem) return { ...base, ...empty, ready: false };

  const parsed = parseRows(rows, headerIndex, mapping);
  const match = resolveItems(parsed.lines.map((l) => l.itemName), input.catalogue);
  const brandOf = new Map(input.catalogue.map((c) => [c.id, c.brandId]));

  const lines: ResolvedLine[] = [];
  const missing = new Map<string, UnmatchedItem>();
  for (const l of parsed.lines) {
    const m = match.get(l.itemName)!;
    if (m.skuId !== null) lines.push({ ...l, skuId: m.skuId, brandId: brandOf.get(m.skuId)! });
    else {
      const entry = missing.get(l.itemName) ?? { name: l.itemName, why: m.why, lines: 0 };
      entry.lines++;
      missing.set(l.itemName, entry);
    }
  }
  const unmatched = [...missing.values()].sort((a, b) => b.lines - a.lines);

  return {
    ...base,
    lines,
    issues: parsed.issues,
    warnings: parsed.warnings,
    skippedVouchers: parsed.skippedVouchers,
    unmatched,
    ready: parsed.issues.length === 0 && unmatched.length === 0 && lines.length > 0,
  };
}
