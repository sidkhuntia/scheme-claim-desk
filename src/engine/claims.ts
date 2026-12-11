import { monthOf } from "./dates";
import type { Claim, ClaimLine, InvoiceLine, LineResult } from "./types";
import { lineKey } from "./types";

// One claim per rule version and month. Each line is claimed at most once: a line key in
// `alreadyClaimed` is skipped, and a repeated result for the same line is ignored.
export function buildClaims(
  results: readonly LineResult[],
  lines: readonly InvoiceLine[],
  alreadyClaimed: ReadonlySet<string> = new Set(),
): Claim[] {
  const byKey = new Map(lines.map((l) => [lineKey(l), l]));
  const seen = new Set<string>();
  const claims = new Map<string, Claim>();

  for (const r of results) {
    if (r.ruleVersionId === null || r.claimablePaise <= 0) continue;
    if (alreadyClaimed.has(r.lineKey) || seen.has(r.lineKey)) continue;
    const line = byKey.get(r.lineKey);
    if (!line) continue;
    seen.add(r.lineKey);

    const month = monthOf(line.date);
    const key = `${r.ruleVersionId}|${month}`;
    const claim = claims.get(key) ?? { ruleVersionId: r.ruleVersionId, month, totalPaise: 0, lines: [] };
    const claimLine: ClaimLine = {
      lineKey: r.lineKey,
      ruleVersionId: r.ruleVersionId,
      month,
      retailerId: line.retailerId,
      amountPaise: r.claimablePaise,
      clause: r.clause,
    };
    claim.lines.push(claimLine);
    claim.totalPaise += claimLine.amountPaise;
    claims.set(key, claim);
  }
  return [...claims.values()];
}
