import "server-only";
import { rows } from "@/lib/data";
import type { userClient } from "@/lib/db";
import { loadLatestRun } from "@/imports/store";
import type { FreshnessFacts } from "./freshness";
import type { WorkspaceFacts } from "./onboarding";

type Db = Awaited<ReturnType<typeof userClient>>;

async function count(query: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count: n, error } = await query;
  if (error) throw new Error("Could not read the workspace.");
  return n ?? 0;
}

async function newest(query: PromiseLike<{ data: unknown }>, column: string): Promise<string | null> {
  const first = rows<Record<string, string | null>>((await query).data)[0];
  return first?.[column] ?? null;
}

export type WorkspaceState = {
  facts: WorkspaceFacts;
  freshnessFacts: FreshnessFacts;
  run: { id: string; createdAt: string; lineCount: number } | null;
  // First and last invoice date held, for the reporting scope.
  invoiceRange: { from: string; to: string } | null;
  confirmedSchemeCount: number;
};

// Everything the overview needs to know about what has been set up, read as counts and newest
// timestamps so it stays cheap however many invoice lines are stored.
export async function loadWorkspaceState(db: Db): Promise<WorkspaceState> {
  const [run, skuCount, confirmedSchemeCount, invoiceLineCount, claimCount, latestImportAt, latestRuleConfirmedAt, first, last] = await Promise.all([
    loadLatestRun(db),
    count(db.from("sku").select("id", { count: "exact", head: true })),
    count(db.from("scheme_rule_version").select("id", { count: "exact", head: true }).eq("status", "confirmed")),
    count(db.from("invoice_line").select("id", { count: "exact", head: true })),
    count(db.from("claim").select("id", { count: "exact", head: true })),
    newest(db.from("import_batch").select("created_at").order("created_at", { ascending: false }).limit(1), "created_at"),
    newest(db.from("scheme_rule_version").select("confirmed_at").eq("status", "confirmed").order("confirmed_at", { ascending: false }).limit(1), "confirmed_at"),
    newest(db.from("invoice").select("invoice_date").order("invoice_date", { ascending: true }).limit(1), "invoice_date"),
    newest(db.from("invoice").select("invoice_date").order("invoice_date", { ascending: false }).limit(1), "invoice_date"),
  ]);
  return {
    facts: { skuCount, confirmedSchemeCount, invoiceLineCount, hasRun: run !== null, claimCount },
    freshnessFacts: { run: run ? { createdAt: run.createdAt, lineCount: run.lineCount } : null, currentLineCount: invoiceLineCount, latestImportAt, latestRuleConfirmedAt },
    run,
    invoiceRange: first && last ? { from: first, to: last } : null,
    confirmedSchemeCount,
  };
}
