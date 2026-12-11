import { inWindow, monthOf } from "./dates";
import { percentOf, withinTolerance } from "./money";
import type { Provenanced } from "./rule";
import {
  lineKey,
  type ClauseRef,
  type ConfirmedRule,
  type Evaluation,
  type InvoiceLine,
  type LineResult,
  type ReasonCode,
  type RetailerMonth,
} from "./types";

// Rounding, per scheme type (all integer paise, half up, line by line):
// - flat_percent: percentOf(base, percentBp) on each line.
// - slab_monthly_value: the slab is chosen from the retailer's total for the month, then
//   percentOf(base, slabBp) is applied to each line. The slab rate applies to the whole
//   value, not only the part above the threshold. A total exactly equal to a slab's
//   minimum earns that slab.
// - free_goods: floor(quantity / buyQty) * freeQty units per line, valued at the line rate.
// The base is the gross value before scheme discount, plus GST when the rule says post_gst.
// A rule that does not state its basis is read as pre_gst; the rule card asks the user.

const clause = (field: string, p: Provenanced<unknown>): ClauseRef => ({
  field,
  quote: p.quote,
  page: p.page,
  source: p.source,
});

const baseOf = (rule: ConfirmedRule, line: InvoiceLine) =>
  rule.rule.valueBasis?.value === "post_gst" ? line.grossPaise + line.gstPaise : line.grossPaise;

const covers = (rule: ConfirmedRule, line: InvoiceLine) =>
  rule.coveredSkuIds.includes(line.skuId) && !rule.excludedSkuIds.includes(line.skuId);

const inRuleWindow = (rule: ConfirmedRule, line: InvoiceLine) =>
  inWindow(line.date, rule.rule.validFrom.value, rule.rule.validTo.value);

const applies = (rule: ConfirmedRule, line: InvoiceLine) =>
  rule.brandId === line.brandId && inRuleWindow(rule, line) && covers(rule, line);

const givenOf = (rule: ConfirmedRule, line: InvoiceLine) =>
  rule.rule.type === "free_goods" ? line.freeQuantity * line.ratePaise : line.discountGivenPaise;

const slabFor = (slabs: { minPaise: number; percentBp: number }[], totalPaise: number) =>
  slabs.findLast((s) => totalPaise >= s.minPaise)?.percentBp ?? null;

function unevaluated(line: InvoiceLine, reason: ReasonCode, ruleVersionId: string | null): LineResult {
  return {
    lineKey: lineKey(line),
    ruleVersionId,
    status: "not_evaluated",
    reason,
    expectedPaise: 0,
    givenPaise: 0,
    variancePaise: 0,
    claimablePaise: 0,
    clause: null,
  };
}

function rejected(
  line: InvoiceLine,
  rule: ConfirmedRule,
  status: "outside_window" | "sku_not_covered",
  reason: ReasonCode,
  ref: ClauseRef,
): LineResult {
  const given = givenOf(rule, line);
  return {
    lineKey: lineKey(line),
    ruleVersionId: rule.versionId,
    status,
    reason,
    expectedPaise: 0,
    givenPaise: given,
    variancePaise: given,
    claimablePaise: 0,
    clause: ref,
  };
}

// A discount was given but no rule of the brand applies: explain why the closest rule does not.
function whyNotApplicable(line: InvoiceLine, rules: ConfirmedRule[]): LineResult {
  const sameSku = rules.filter((r) => covers(r, line));
  if (sameSku.length > 0) {
    const rule = sameSku.toSorted((a, b) => b.rule.validTo.value.localeCompare(a.rule.validTo.value))[0];
    const before = line.date < rule.rule.validFrom.value;
    return rejected(
      line,
      rule,
      "outside_window",
      before ? "before_start" : "after_end",
      clause(before ? "validFrom" : "validTo", before ? rule.rule.validFrom : rule.rule.validTo),
    );
  }
  const closest = rules.toSorted(
    (a, b) =>
      Number(b.excludedSkuIds.includes(line.skuId)) - Number(a.excludedSkuIds.includes(line.skuId)) ||
      b.rule.validTo.value.localeCompare(a.rule.validTo.value) ||
      a.versionId.localeCompare(b.versionId),
  );
  const rule = closest[0];
  const excluded = rule.excludedSkuIds.includes(line.skuId);
  return rejected(
    line,
    rule,
    "sku_not_covered",
    excluded ? "sku_excluded" : "sku_not_in_scheme",
    excluded && rule.rule.excludedSkus
      ? clause("excludedSkus", rule.rule.excludedSkus)
      : clause("coveredSkus", rule.rule.coveredSkus),
  );
}

type Judged = { expected: number; given: number; ref: ClauseRef; detail?: LineResult["detail"] };

function judge(line: InvoiceLine, rule: ConfirmedRule, monthBase: Map<string, number>): Judged | LineResult {
  const r = rule.rule;
  const given = givenOf(rule, line);
  switch (r.type) {
    case "flat_percent":
      return {
        expected: percentOf(baseOf(rule, line), r.percentBp.value),
        given,
        ref: clause("percentBp", r.percentBp),
        detail: { givenBp: line.discountGivenPaise > 0 ? bpOf(line.discountGivenPaise, baseOf(rule, line)) : 0 },
      };
    case "slab_monthly_value": {
      const total = monthBase.get(slabKey(rule.versionId, line.retailerId, monthOf(line.date))) ?? 0;
      const slabBp = slabFor(r.slabs.value, total);
      return {
        expected: slabBp === null ? 0 : percentOf(baseOf(rule, line), slabBp),
        given,
        ref: clause("slabs", r.slabs),
        detail: {
          monthBasePaise: total,
          slabBp,
          givenBp: line.discountGivenPaise > 0 ? bpOf(line.discountGivenPaise, baseOf(rule, line)) : 0,
        },
      };
    }
    case "free_goods": {
      if (rule.freeSkuId !== undefined && rule.freeSkuId !== line.skuId) {
        return unevaluated(line, "free_sku_differs", rule.versionId);
      }
      const expectedUnits = Math.floor(line.quantity / r.buyQty.value) * r.freeQty.value;
      return {
        expected: expectedUnits * line.ratePaise,
        given,
        ref: clause("buyQty", r.buyQty),
        detail: { expectedUnits, givenUnits: line.freeQuantity },
      };
    }
  }
}

const bpOf = (amount: number, base: number) => (base === 0 ? 0 : Math.round((amount * 10000) / base));

const slabKey = (versionId: string, retailerId: string, month: string) => `${versionId}|${retailerId}|${month}`;

function classify(line: InvoiceLine, rule: ConfirmedRule, j: Judged): LineResult {
  const variance = j.given - j.expected;
  const base = {
    lineKey: lineKey(line),
    ruleVersionId: rule.versionId,
    expectedPaise: j.expected,
    givenPaise: j.given,
    variancePaise: variance,
    claimablePaise: Math.max(0, Math.min(j.given, j.expected)),
    clause: j.ref,
    detail: j.detail,
  };
  const match =
    rule.rule.type === "free_goods"
      ? j.detail?.givenUnits === j.detail?.expectedUnits
      : withinTolerance(j.given, j.expected);

  if (rule.rule.type === "slab_monthly_value" && j.detail?.slabBp === null) {
    return match
      ? { ...base, status: "below_slab", reason: "below_lowest_slab" }
      : { ...base, status: "benefit_mismatch", reason: "given_below_slab" };
  }
  if (rule.rule.type === "free_goods" && j.expected === 0 && match) {
    return { ...base, status: "below_slab", reason: "below_buy_qty" };
  }
  if (match) return { ...base, status: "qualifies", reason: "matches_rule" };

  if (rule.rule.type === "slab_monthly_value" && variance > 0 && matchesAnotherSlab(line, rule)) {
    return { ...base, status: "benefit_mismatch", reason: "wrong_slab" };
  }
  return { ...base, status: "benefit_mismatch", reason: variance > 0 ? "over_given" : "under_given" };
}

function matchesAnotherSlab(line: InvoiceLine, rule: ConfirmedRule): boolean {
  if (rule.rule.type !== "slab_monthly_value") return false;
  return rule.rule.slabs.value.some((s) =>
    withinTolerance(percentOf(baseOf(rule, line), s.percentBp), line.discountGivenPaise),
  );
}

export function evaluate(lines: readonly InvoiceLine[], rules: readonly ConfirmedRule[]): Evaluation {
  const rulesByBrand = Map.groupBy(rules, (r) => r.brandId);

  const monthBase = new Map<string, number>();
  for (const rule of rules) {
    if (rule.rule.type !== "slab_monthly_value") continue;
    for (const line of lines) {
      if (!applies(rule, line)) continue;
      const key = slabKey(rule.versionId, line.retailerId, monthOf(line.date));
      monthBase.set(key, (monthBase.get(key) ?? 0) + baseOf(rule, line));
    }
  }

  const results = lines.map((line): LineResult => {
    const brandRules = rulesByBrand.get(line.brandId) ?? [];
    if (brandRules.length === 0) return unevaluated(line, "no_rule", null);

    const applicable = brandRules.filter((r) => applies(r, line));
    if (applicable.length > 1) return unevaluated(line, "overlapping_schemes", null);
    if (applicable.length === 0) {
      const anyGiven = line.discountGivenPaise > 0 || line.freeQuantity > 0;
      return anyGiven ? whyNotApplicable(line, brandRules) : unevaluated(line, "no_applicable_rule", null);
    }

    const rule = applicable[0];
    const judged = judge(line, rule, monthBase);
    return "status" in judged ? judged : classify(line, rule, judged);
  });

  return { results, retailerMonths: summariseSlabs(lines, rules, monthBase) };
}

function summariseSlabs(
  lines: readonly InvoiceLine[],
  rules: readonly ConfirmedRule[],
  monthBase: Map<string, number>,
): RetailerMonth[] {
  const out = new Map<string, RetailerMonth>();
  for (const rule of rules) {
    if (rule.rule.type !== "slab_monthly_value") continue;
    for (const line of lines) {
      if (!applies(rule, line)) continue;
      const month = monthOf(line.date);
      const key = slabKey(rule.versionId, line.retailerId, month);
      const basePaise = monthBase.get(key) ?? 0;
      const slabBp = slabFor(rule.rule.slabs.value, basePaise);
      const entry = out.get(key) ?? {
        ruleVersionId: rule.versionId,
        retailerId: line.retailerId,
        month,
        basePaise,
        slabBp,
        expectedPaise: 0,
        givenPaise: 0,
      };
      entry.expectedPaise += slabBp === null ? 0 : percentOf(baseOf(rule, line), slabBp);
      entry.givenPaise += line.discountGivenPaise;
      out.set(key, entry);
    }
  }
  return [...out.values()];
}
