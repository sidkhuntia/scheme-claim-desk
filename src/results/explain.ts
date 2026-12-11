import type { ConfirmedRule, InvoiceLine, LineResult } from "@/engine";
import { formatDate, formatInr, formatPercent } from "@/lib/format";

export type ExplainInput = {
  result: LineResult;
  line: Pick<InvoiceLine, "voucherNo" | "date" | "quantity" | "freeQuantity">;
  retailer: string;
  rule: ConfirmedRule | null;
};

// A discount a person should look at: it does not match the scheme, or no scheme allows it.
export const needsAttention = (r: Pick<LineResult, "status">) =>
  r.status === "benefit_mismatch" || r.status === "outside_window" || r.status === "sku_not_covered";

// One sentence, in the distributor's words, saying what the engine found and why.
export function explain({ result: r, line, retailer, rule }: ExplainInput): string {
  const d = r.detail;
  const base = d?.monthBasePaise !== undefined ? formatInr(d.monthBasePaise) : null;
  const code = rule?.rule.schemeCode.value ?? "the scheme";
  const lowest = rule?.rule.type === "slab_monthly_value" ? rule.rule.slabs.value[0].minPaise : null;

  switch (r.reason) {
    case "matches_rule":
      return `Matches ${code}.`;
    case "wrong_slab":
      return `${line.voucherNo} gives ${formatPercent(d?.givenBp ?? 0)} but ${retailer} is at ${base} this month, so the slab is ${formatPercent(d?.slabBp ?? 0)}. That is ${formatInr(r.variancePaise)} too much on this line.`;
    case "over_given":
      return d?.expectedUnits !== undefined
        ? `${d.givenUnits} free units were given where ${code} allows ${d.expectedUnits}.`
        : `${formatInr(r.givenPaise)} was given where ${code} allows ${formatInr(r.expectedPaise)}: ${formatInr(r.variancePaise)} too much. The brand will not pay the extra.`;
    case "under_given":
      return d?.expectedUnits !== undefined
        ? `${d.givenUnits} free units were given where ${code} requires ${d.expectedUnits}.`
        : `${formatInr(r.givenPaise)} was given where ${code} requires ${formatInr(r.expectedPaise)}: ${formatInr(-r.variancePaise)} too little. The retailer is owed the difference, and the brand pays only what was given.`;
    case "given_below_slab":
      return `A discount of ${formatInr(r.givenPaise)} was given but ${retailer} is at ${base} this month, below the lowest slab${lowest === null ? "" : ` of ${formatInr(lowest)}`}. Nothing is due.`;
    case "below_lowest_slab":
      return `${retailer} is at ${base} this month, below the lowest slab${lowest === null ? "" : ` of ${formatInr(lowest)}`}. No discount is due.`;
    case "below_buy_qty":
      return `Quantity ${line.quantity} is below the ${rule?.rule.type === "free_goods" ? rule.rule.buyQty.value : "required"} that earns free goods.`;
    case "after_end":
      return `A discount was given on ${formatDate(line.date)} but ${code} ended on ${formatDate(r.clause?.field === "validTo" && rule ? rule.rule.validTo.value : line.date)}.`;
    case "before_start":
      return `A discount was given on ${formatDate(line.date)} before ${code} started.`;
    case "sku_excluded":
      return `This item is excluded from ${code}, but a benefit of ${formatInr(r.givenPaise)} was given.`;
    case "sku_not_in_scheme":
      return `This item is not covered by any scheme of the brand, but a benefit of ${formatInr(r.givenPaise)} was given.`;
    case "overlapping_schemes":
      return "More than one scheme covers this line, so it was not checked.";
    case "free_sku_differs":
      return `${code} gives a different free item, so this line was not checked.`;
    case "no_rule":
      return "The brand has no confirmed scheme yet.";
    case "no_applicable_rule":
      return "No scheme covers this item on this date.";
  }
}
