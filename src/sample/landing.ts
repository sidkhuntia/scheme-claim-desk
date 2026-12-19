import { evaluate, lineKey, type InvoiceLine } from "@/engine";
import { buildEvidence } from "@/components/evidence/model";
import { formatDate, formatInr, formatPercent } from "@/lib/format";
import { retailers, skuById, skus } from "./catalogue";
import { circulars } from "./circulars";
import { buildSample, SAMPLE_TODAY } from "./invoices";
import { confirmedSampleRules, sampleSchemes } from "./schemes";

// What the public page shows about the sample distributor, taken from the same sample and engine
// the demo workspace is seeded from. Nothing here is typed in by hand: a figure on the page is a
// figure the engine produced, and a test holds it to the circular's own wording.

export type SampleFacts = { historyLines: number; retailers: number; skus: number; circularFiles: number };

export type LandingScenarioId = "pre-dispatch" | "month-end";

// Small, plain data for the browser. No engine objects and none of the 3,274 lines.
export type LandingScenario = {
  id: LandingScenarioId;
  tabLabel: string;
  tone: "violation" | "ok";
  statusLabel: string;
  voucherNo: string;
  retailer: string;
  item: string;
  date: string;
  given: string;
  allowed: string;
  difference: string;
  claimable: string;
  // The retailer's purchases for the month and the rate the engine applied, as a sentence.
  basis: string | null;
  scheme: string;
  circularFile: string;
  quote: string;
  page: number;
  explanation: string;
  // The figures behind the sentence, for the test.
  raw: { givenPaise: number; allowedPaise: number; differencePaise: number; claimablePaise: number; monthBasePaise: number | null; slabBp: number | null };
};

let memo: { facts: SampleFacts; scenarios: [LandingScenario, LandingScenario] } | null = null;

function compute() {
  const sample = buildSample();
  const rules = confirmedSampleRules();
  const { results } = evaluate([...sample.history, ...sample.daily], rules);
  const byKey = new Map(results.map((r) => [r.lineKey, r]));
  const ruleById = new Map(rules.map((r) => [r.versionId, r]));
  const schemeById = new Map(sampleSchemes.map((s) => [s.versionId, s]));

  const scenario = (id: LandingScenarioId, tabLabel: string, voucher: string): LandingScenario => {
    const line = sample.daily.find((l) => l.voucherNo === voucher) as InvoiceLine;
    const result = byKey.get(lineKey(line))!;
    const cr = result.ruleVersionId ? ruleById.get(result.ruleVersionId) : undefined;
    const scheme = result.ruleVersionId ? schemeById.get(result.ruleVersionId) : undefined;
    const e = buildEvidence({
      result,
      line,
      retailer: retailers.find((r) => r.id === line.retailerId)!.name,
      item: skuById.get(line.skuId)!.name,
      version: cr && scheme ? { id: cr.versionId, schemeCode: scheme.schemeCode, version: scheme.version, rule: cr.rule } : null,
    });
    const circular = circulars.find((c) => c.id === scheme?.circularId);
    const d = result.detail;
    const base = d?.monthBasePaise ?? null;
    const slab = d?.slabBp ?? null;
    const flagged = result.status !== "qualifies";
    return {
      id,
      tabLabel,
      tone: flagged ? "violation" : "ok",
      statusLabel: flagged ? "Fix before dispatch" : "Ready to claim",
      voucherNo: e.voucherNo,
      retailer: e.retailer,
      item: e.item,
      date: formatDate(e.date),
      given: formatInr(e.givenPaise),
      allowed: formatInr(e.allowedPaise),
      difference: `${e.differencePaise > 0 ? "+" : ""}${formatInr(e.differencePaise)}`,
      claimable: formatInr(e.claimablePaise),
      basis: base !== null && slab !== null ? `${formatInr(base)} bought this month, so the ${formatPercent(slab)} slab applies` : null,
      scheme: e.scheme ? `${e.scheme.code} v${e.scheme.version}` : "",
      circularFile: circular?.file ?? "",
      quote: e.quote?.text ?? "",
      page: e.quote?.page ?? 1,
      explanation: e.reason,
      raw: {
        givenPaise: e.givenPaise,
        allowedPaise: e.allowedPaise,
        differencePaise: e.differencePaise,
        claimablePaise: e.claimablePaise,
        monthBasePaise: base,
        slabBp: slab,
      },
    };
  };

  return {
    facts: {
      historyLines: sample.history.length,
      retailers: retailers.length,
      skus: skus.length,
      circularFiles: circulars.length,
    },
    scenarios: [
      scenario("pre-dispatch", "Before dispatch", "INV-2291"),
      scenario("month-end", "Month-end claim", "INV-2288"),
    ] as [LandingScenario, LandingScenario],
  };
}

export const sampleFacts = (): SampleFacts => (memo ??= compute()).facts;
export const landingScenarios = (): [LandingScenario, LandingScenario] => (memo ??= compute()).scenarios;
export const SAMPLE_AS_OF = SAMPLE_TODAY;
