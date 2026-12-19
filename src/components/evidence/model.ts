import type { InvoiceLine, LineResult, LineStatus, SchemeRule } from "@/engine";
import { percentOf } from "@/engine";
import { formatDate, formatInr, formatPercent } from "@/lib/format";
import { explain } from "@/results/explain";
import { STATUS_LABEL } from "@/results/labels";

// The evidence for one invoice line, as plain serialisable data. It is built on the server from
// the stored result and the confirmed rule version the result names, so what the drawer shows is
// what was calculated, never a second calculation.

export type EvidenceInput = {
  // The stored result for the line.
  result: Pick<LineResult, "ruleVersionId" | "status" | "reason" | "expectedPaise" | "givenPaise" | "variancePaise" | "claimablePaise" | "clause" | "detail">;
  line: Pick<InvoiceLine, "voucherNo" | "lineNo" | "date" | "quantity" | "freeQuantity" | "ratePaise" | "grossPaise" | "gstPaise" | "discountGivenPaise">;
  retailer: string;
  item: string;
  // The confirmed version the result rests on; null when the line matched no scheme or the version cannot be read.
  version: { id: string; schemeCode: string; version: number; rule: SchemeRule } | null;
};

export type EvidenceTone = "ok" | "check" | "violation" | "neutral";

export type EvidenceView = {
  voucherNo: string;
  retailer: string;
  date: string;
  item: string;
  quantity: number;
  status: LineStatus;
  statusLabel: string;
  tone: EvidenceTone;
  givenPaise: number;
  allowedPaise: number;
  // Given minus allowed. Positive means more was given than the scheme allows.
  differencePaise: number;
  claimablePaise: number;
  scheme: { code: string; version: number; versionId: string } | null;
  // The steps of the calculation, each a label and a value, in the order they are applied.
  formula: { label: string; value: string }[];
  // One sentence: what was found and why.
  reason: string;
  quote: { text: string; page: number; source: "verified" | "user"; field: string } | null;
  // The scheme review page opened at the quoted field; null when there is no stored clause.
  sourceHref: string | null;
  // What cannot be shown, in words. Never silently empty.
  unavailable: string[];
};

const TONE: Record<LineStatus, EvidenceTone> = {
  qualifies: "ok",
  below_slab: "neutral",
  benefit_mismatch: "violation",
  outside_window: "violation",
  sku_not_covered: "check",
  not_evaluated: "neutral",
};

// The review page anchors a field by the name the circular reader uses.
const ANCHOR: Record<string, string> = { percentBp: "percent" };

const baseOf = (rule: SchemeRule, line: EvidenceInput["line"]) => (rule.valueBasis?.value === "post_gst" ? line.grossPaise + line.gstPaise : line.grossPaise);

function formulaOf({ result, line, version }: EvidenceInput): { label: string; value: string }[] {
  if (!version) return [];
  const rule = version.rule;
  const d = result.detail;
  const base = baseOf(rule, line);
  switch (rule.type) {
    case "flat_percent":
      return [
        { label: "Line value", value: formatInr(base) },
        { label: "Scheme rate", value: formatPercent(rule.percentBp.value) },
        { label: "Allowed", value: `${formatPercent(rule.percentBp.value)} of ${formatInr(base)} = ${formatInr(result.expectedPaise)}` },
      ];
    case "slab_monthly_value": {
      const steps: { label: string; value: string }[] = [];
      if (d?.monthBasePaise !== undefined) steps.push({ label: "Retailer's purchases this month", value: formatInr(d.monthBasePaise) });
      const slab = d?.slabBp ?? null;
      const floor = slab === null ? undefined : rule.slabs.value.findLast((s) => s.percentBp === slab)?.minPaise;
      steps.push({ label: "Slab reached", value: slab === null ? "Below the lowest slab" : `${formatPercent(slab)}${floor === undefined ? "" : ` (from ${formatInr(floor)})`}` });
      steps.push({ label: "Line value", value: formatInr(base) });
      steps.push({
        label: "Allowed",
        value: slab === null ? formatInr(0) : `${formatPercent(slab)} of ${formatInr(base)} = ${formatInr(percentOf(base, slab))}`,
      });
      return steps;
    }
    case "free_goods": {
      const steps = [
        { label: "Scheme", value: `Buy ${rule.buyQty.value}, get ${rule.freeQty.value} free` },
        { label: "Quantity billed", value: String(line.quantity) },
      ];
      if (d?.expectedUnits !== undefined) {
        steps.push({ label: "Free units allowed", value: `${d.expectedUnits} (billed ${d.givenUnits ?? line.freeQuantity})` });
        steps.push({ label: "Allowed value", value: `${d.expectedUnits} × ${formatInr(line.ratePaise)} = ${formatInr(result.expectedPaise)}` });
      }
      return steps;
    }
  }
}

export function buildEvidence(input: EvidenceInput): EvidenceView {
  const { result, line, retailer, item, version } = input;
  const unavailable: string[] = [];
  const clause = result.clause;

  if (result.status === "not_evaluated" && !version) unavailable.push("No scheme was applied to this line, so there is no calculation or quotation.");
  else if (!version) unavailable.push("The scheme version this result rests on could not be read.");
  if (!clause && result.status !== "not_evaluated") unavailable.push("No quotation was stored for this result.");

  const rule = version ? { versionId: version.id, brandId: "", rule: version.rule, coveredSkuIds: [], excludedSkuIds: [] } : null;
  return {
    voucherNo: line.voucherNo,
    retailer,
    date: line.date,
    item,
    quantity: line.quantity,
    status: result.status,
    statusLabel: STATUS_LABEL[result.status],
    tone: TONE[result.status],
    givenPaise: result.givenPaise,
    allowedPaise: result.expectedPaise,
    differencePaise: result.variancePaise,
    claimablePaise: result.claimablePaise,
    scheme: version ? { code: version.schemeCode, version: version.version, versionId: version.id } : null,
    formula: formulaOf(input),
    reason: explain({ result: { ...result, lineKey: "", detail: result.detail ?? undefined }, line, retailer, rule }),
    quote: clause ? { text: clause.quote, page: clause.page, source: clause.source, field: clause.field } : null,
    sourceHref: clause && version ? `/schemes/${version.id}#quote-${ANCHOR[clause.field] ?? clause.field}` : null,
    unavailable,
  };
}

export const evidenceDate = (e: Pick<EvidenceView, "date">) => formatDate(e.date);

export type ClaimLineEvidenceInput = {
  // What the claim recorded for this line.
  claimLine: { amountPaise: number; clause: { quote: string; page: number; source: "verified" | "user"; field: string } | null };
  line: EvidenceInput["line"];
  retailer: string;
  item: string;
  // The version the claim was built from, never the latest one.
  version: EvidenceInput["version"];
  // The line's result in the latest check, when there is one.
  latest: EvidenceInput["result"] | null;
};

// The evidence for a line of a claim. The claim keeps its own amount and quotation, and the scheme
// version it was built from. When the latest check still rests on that version its calculation is
// shown. When it does not, or the line is no longer in the check, the calculation is not shown and
// the drawer says why, rather than showing figures from a different scheme version.
export function buildClaimLineEvidence(input: ClaimLineEvidenceInput): EvidenceView {
  const { claimLine, line, retailer, item, version, latest } = input;
  if (latest && version && latest.ruleVersionId === version.id) {
    return buildEvidence({ result: { ...latest, clause: latest.clause ?? claimLine.clause ?? null }, line, retailer, item, version });
  }
  const unavailable = [
    latest
      ? "The latest check applied a different version of this scheme, so its calculation is not shown. The amount and wording below are what the claim recorded."
      : "This line is not in the latest check, so its calculation is not shown. The amount and wording below are what the claim recorded.",
  ];
  if (!version) unavailable.push("The scheme version this claim was built from could not be read.");
  if (!claimLine.clause) unavailable.push("No quotation was stored for this line.");
  const clause = claimLine.clause;
  return {
    voucherNo: line.voucherNo,
    retailer,
    date: line.date,
    item,
    quantity: line.quantity,
    status: "qualifies",
    statusLabel: STATUS_LABEL.qualifies,
    tone: "ok",
    givenPaise: line.discountGivenPaise,
    allowedPaise: claimLine.amountPaise,
    differencePaise: line.discountGivenPaise - claimLine.amountPaise,
    claimablePaise: claimLine.amountPaise,
    scheme: version ? { code: version.schemeCode, version: version.version, versionId: version.id } : null,
    formula: [],
    reason: `Included in the claim at ${formatInr(claimLine.amountPaise)}.`,
    quote: clause ? { text: clause.quote, page: clause.page, source: clause.source, field: clause.field } : null,
    sourceHref: clause && version ? `/schemes/${version.id}#quote-${ANCHOR[clause.field] ?? clause.field}` : null,
    unavailable,
  };
}
