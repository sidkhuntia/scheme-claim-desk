import { buildClaims, evaluate, lineKey, type LineResult } from "@/engine";
import { buildSample, HISTORY_END, SAMPLE_TODAY, type Sample } from "./invoices";
import { confirmedSampleRules, sampleSchemes } from "./schemes";

const codeOf = new Map(sampleSchemes.map((s) => [s.versionId, s.schemeCode]));
const slim = (r: LineResult) => ({
  lineKey: r.lineKey,
  scheme: r.ruleVersionId ? codeOf.get(r.ruleVersionId) : null,
  status: r.status,
  reason: r.reason,
  expectedPaise: r.expectedPaise,
  givenPaise: r.givenPaise,
  variancePaise: r.variancePaise,
  claimablePaise: r.claimablePaise,
});

// What the engine must say about the sample data. The planted errors are written down when the
// data is made, from the rule and the amount planted; everything else here is the engine's own
// answer, committed so that a change in behaviour shows up as a diff to review.
export function buildGolden(sample: Sample = buildSample()) {
  const rules = confirmedSampleRules();
  const all = [...sample.history, ...sample.daily];
  const { results } = evaluate(all, rules);
  const byKey = new Map(results.map((r) => [r.lineKey, r]));
  const history = sample.history.map((l) => byKey.get(lineKey(l))!);

  const statusCounts: Record<string, number> = {};
  for (const r of history) statusCounts[`${r.status}/${r.reason}`] = (statusCounts[`${r.status}/${r.reason}`] ?? 0) + 1;

  const allClaims = buildClaims(history, sample.history);
  const owedPaise = allClaims.reduce((s, c) => s + c.totalPaise, 0);
  const claimedPaise = sample.claims.reduce((s, c) => s + c.totalPaise, 0);
  const settledPaise = sample.claims.reduce((s, c) => s + c.settledPaise, 0);

  return {
    description:
      "Expected engine output for the sample data. plantedErrors come from the generator; the rest is the engine's own output, committed so changes show as a diff.",
    historyThrough: HISTORY_END,
    today: SAMPLE_TODAY,
    historyLines: sample.history.length,
    statusCounts: Object.fromEntries(Object.entries(statusCounts).sort()),
    plantedErrors: sample.planted.map((p) => ({ ...p, scheme: byKey.get(p.lineKey)?.ruleVersionId ? codeOf.get(byKey.get(p.lineKey)!.ruleVersionId!) : null })),
    headline: {
      owedPaise,
      claimedPaise,
      settledPaise,
      shortPaidPaise: claimedPaise - settledPaise,
      notYetClaimedPaise: owedPaise - claimedPaise,
    },
    owedByScheme: allClaims
      .map((c) => ({ scheme: codeOf.get(c.ruleVersionId)!, month: c.month, claimablePaise: c.totalPaise, lines: c.lines.length }))
      .sort((a, b) => a.scheme.localeCompare(b.scheme) || a.month.localeCompare(b.month)),
    seededClaims: sample.claims.map((c) => ({
      scheme: codeOf.get(c.ruleVersionId)!,
      period: c.period,
      status: c.status,
      totalPaise: c.totalPaise,
      settledPaise: c.settledPaise,
      lines: c.lines.length,
      shortPaid: c.shortPaid,
    })),
    neverClaimed: sample.neverClaimed.map((k) => ({ lineKey: k, amountPaise: byKey.get(k)!.claimablePaise })),
    dailyCheck: sample.daily.map((l) => slim(byKey.get(lineKey(l))!)),
  };
}
