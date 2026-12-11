import "server-only";
import { evaluate } from "@/engine";
import type { userClient } from "@/lib/db";
import { loadConfirmedRules, loadLines, saveEvaluation } from "@/imports/store";

type Db = Awaited<ReturnType<typeof userClient>>;

export type RunSummary = { lines: number; rules: number; runId: string };

// Checks every stored invoice line against the latest confirmed version of each scheme and keeps
// the result as the current run.
export async function runEvaluation(db: Db, tenantId: string): Promise<{ ok: true; run: RunSummary } | { ok: false; message: string }> {
  const [stored, rules] = await Promise.all([loadLines(db), loadConfirmedRules(db)]);
  if (stored.length === 0) return { ok: false, message: "There are no invoices yet. Import a sales register first." };
  if (rules.length === 0) return { ok: false, message: "There are no confirmed schemes yet. Confirm a scheme on the Schemes page first." };

  const { results } = evaluate(stored.map((s) => s.line), rules);
  const saved = await saveEvaluation(db, tenantId, stored, results);
  if (!saved.ok) return { ok: false, message: "Could not save the result. Try again." };
  return { ok: true, run: { lines: results.length, rules: rules.length, runId: saved.runId } };
}
