import { evaluate, lineKey, monthOf, type ConfirmedRule, type InvoiceLine } from "@/engine";
import type { ResolvedLine } from "@/imports/analyse";
import type { StoredLine } from "@/imports/store";
import { buildEvidence, type EvidenceView } from "@/components/evidence/model";
import { explain, needsAttention } from "./explain";
import { STATUS_LABEL } from "./labels";

export type DailyRow = {
  voucherNo: string;
  lineNo: number;
  retailer: string;
  item: string;
  quantity: number;
  status: string;
  attention: boolean;
  text: string;
  expectedPaise: number;
  givenPaise: number;
  variancePaise: number;
  schemeCode: string | null;
  quote: string | null;
  page: number | null;
  // The voucher number is already stored. Saving leaves the stored copy as it is.
  alreadyStored: boolean;
  evidence: EvidenceView;
};

export type DailyCheck = {
  rows: DailyRow[];
  matches: number;
  toFix: number;
  // Given beyond what the schemes allow on lines that need attention. Brands will not pay it.
  excessPaise: number;
  // Owed to retailers: what the schemes require and the invoice did not give.
  shortfallPaise: number;
  newVouchers: number;
  storedVouchers: number;
};

// Checks the invoices a person is about to dispatch against the confirmed schemes, together with
// what the month already holds, so a slab is judged on the retailer's real month to date. An
// invoice already stored under the same voucher number is replaced by the new version, not counted twice.
export function checkToday(
  fresh: readonly ResolvedLine[],
  stored: readonly StoredLine[],
  retailerIds: ReadonlyMap<string, string>,
  rules: readonly (ConfirmedRule & { schemeCode: string; version?: number })[],
  itemName: (skuId: string) => string,
): DailyCheck {
  const vouchers = new Set(fresh.map((l) => l.voucherNo));
  const storedVouchers = new Set(stored.filter((s) => vouchers.has(s.line.voucherNo)).map((s) => s.line.voucherNo));
  const newLines: { line: InvoiceLine; retailer: string; item: string }[] = fresh.map((l) => ({
    retailer: l.retailerName,
    item: itemName(l.skuId),
    line: {
      voucherNo: l.voucherNo,
      lineNo: l.lineNo,
      date: l.date,
      retailerId: retailerIds.get(l.retailerName) ?? `new:${l.retailerName}`,
      skuId: l.skuId,
      brandId: l.brandId,
      quantity: l.quantity,
      freeQuantity: l.freeQuantity,
      ratePaise: l.ratePaise,
      grossPaise: l.grossPaise,
      gstPaise: l.gstPaise,
      discountGivenPaise: l.discountGivenPaise,
    },
  }));
  const months = new Set(newLines.map((n) => monthOf(n.line.date)));
  const history = stored.filter((s) => !vouchers.has(s.line.voucherNo) && months.has(monthOf(s.line.date))).map((s) => s.line);

  const { results } = evaluate([...history, ...newLines.map((n) => n.line)], rules);
  const byKey = new Map(results.map((r) => [r.lineKey, r]));
  const ruleById = new Map(rules.map((r) => [r.versionId, r]));

  const rows = newLines.map(({ line, retailer, item }): DailyRow => {
    const result = byKey.get(lineKey(line))!;
    const rule = result.ruleVersionId ? (ruleById.get(result.ruleVersionId) ?? null) : null;
    return {
      voucherNo: line.voucherNo,
      lineNo: line.lineNo,
      retailer,
      item,
      quantity: line.quantity,
      status: STATUS_LABEL[result.status],
      attention: needsAttention(result),
      text: explain({ result, line, retailer, rule }),
      expectedPaise: result.expectedPaise,
      givenPaise: result.givenPaise,
      variancePaise: result.variancePaise,
      schemeCode: rule?.schemeCode ?? null,
      quote: result.clause?.quote ?? null,
      page: result.clause?.page ?? null,
      alreadyStored: storedVouchers.has(line.voucherNo),
      evidence: buildEvidence({
        result,
        line,
        retailer,
        item,
        version: rule ? { id: rule.versionId, schemeCode: rule.schemeCode, version: rule.version ?? 1, rule: rule.rule } : null,
      }),
    };
  });
  const flagged = rows.filter((r) => r.attention);
  return {
    rows,
    matches: rows.filter((r) => !r.attention && r.status === STATUS_LABEL.qualifies).length,
    toFix: flagged.length,
    excessPaise: flagged.reduce((n, r) => n + Math.max(0, r.variancePaise), 0),
    shortfallPaise: flagged.reduce((n, r) => n + Math.max(0, -r.variancePaise), 0),
    newVouchers: vouchers.size - storedVouchers.size,
    storedVouchers: storedVouchers.size,
  };
}
