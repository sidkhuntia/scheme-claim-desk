import type { Analysis, UnmatchedItem } from "./analyse";
import type { ColumnMapping } from "./columns";
import type { MappingSource } from "./analyse";
import type { RowIssue } from "./rows";

const SHOWN = 8;

export type Summary = {
  fileName: string;
  header: string[];
  mapping: ColumnMapping;
  mappingSource: MappingSource;
  mappingProblem: string | null;
  lineCount: number;
  voucherCount: number;
  from: string | null;
  to: string | null;
  issues: { shown: RowIssue[]; total: number };
  warningCount: number;
  skippedVouchers: number;
  unmatched: { shown: UnmatchedItem[]; total: number };
  ready: boolean;
  preview: { voucherNo: string; date: string; retailer: string; item: string; quantity: number; ratePaise: number; discountPaise: number }[];
};

// What the screen needs to show about an analysed file: small and safe to send to the browser.
export function summarise(fileName: string, a: Extract<Analysis, { ok: true }>): Summary {
  const dates = a.lines.map((l) => l.date).sort();
  return {
    fileName,
    header: a.header,
    mapping: a.mapping,
    mappingSource: a.mappingSource,
    mappingProblem: a.mappingProblem,
    lineCount: a.lines.length,
    voucherCount: new Set(a.lines.map((l) => l.voucherNo)).size,
    from: dates[0] ?? null,
    to: dates.at(-1) ?? null,
    issues: { shown: a.issues.slice(0, SHOWN), total: a.issues.length },
    warningCount: a.warnings.length,
    skippedVouchers: a.skippedVouchers,
    unmatched: { shown: a.unmatched.slice(0, SHOWN), total: a.unmatched.length },
    ready: a.ready,
    preview: a.lines.slice(0, 5).map((l) => ({
      voucherNo: l.voucherNo,
      date: l.date,
      retailer: l.retailerName,
      item: l.itemName,
      quantity: l.quantity,
      ratePaise: l.ratePaise,
      discountPaise: l.discountGivenPaise,
    })),
  };
}
