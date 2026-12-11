import type { Metadata } from "next";
import Link from "next/link";
import type { LineStatus } from "@/engine";
import { RunCheckButton } from "@/components/RunCheckButton";
import { loadCatalogueSkus, loadConfirmedRules, countResults, loadLatestRun, loadLinesByIds, loadResultPage } from "@/imports/store";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { explain } from "@/results/explain";
import { ATTENTION, STATUS_LABEL } from "@/results/labels";

export const metadata: Metadata = { title: "Results | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const PAGE = 50;
const STATUSES = Object.keys(STATUS_LABEL) as LineStatus[];

const ROW = "grid gap-x-4 gap-y-1 md:grid-cols-[11rem_11rem_5.5rem_5.5rem_1fr]";

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  await requireTenant();
  const { show, page } = await searchParams;
  const db = await userClient();
  const run = await loadLatestRun(db);
  const counts = run ? await countResults(db, run.id) : new Map<string, number>();
  const attentionCount = ATTENTION.reduce((n, s) => n + (counts.get(s) ?? 0), 0);

  const shown: readonly LineStatus[] = show === "all" ? STATUSES : STATUSES.includes(show as LineStatus) ? [show as LineStatus] : ATTENTION;
  const filter = show === "all" || STATUSES.includes(show as LineStatus) ? (show as string) : "attention";
  const at = Math.max(0, (Number(page) || 1) - 1) * PAGE;
  const results = run ? await loadResultPage(db, run.id, shown, at, PAGE) : [];
  const total = shown.reduce((n, s) => n + (counts.get(s) ?? 0), 0);

  const [lines, catalogue, rules] = results.length
    ? await Promise.all([loadLinesByIds(db, results.map((r) => r.invoiceLineId)), loadCatalogueSkus(db), loadConfirmedRules(db)])
    : [[], [], []];
  const lineById = new Map(lines.map((l) => [l.id, l]));
  const skuName = new Map(catalogue.map((c) => [c.id, c.name]));
  const ruleById = new Map(rules.map((r) => [r.versionId, r]));

  const tab = (key: string, label: string, n: number) => (
    <li key={key}>
      <Link
        href={key === "attention" ? "/results" : `/results?show=${key}`}
        aria-current={filter === key ? "page" : undefined}
        className={`flex min-h-11 items-center gap-2 px-3 font-sans no-underline ${filter === key ? "border-b-2 border-stamp font-semibold text-ink" : "text-ink-muted hover:text-ink"}`}
      >
        {label} <span className="tabular text-sm">{n.toLocaleString("en-IN")}</span>
      </Link>
    </li>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="heading">Results</h1>
          <p className="mt-1 font-sans text-ink-muted">
            {run
              ? `Checked ${run.lineCount.toLocaleString("en-IN")} invoice lines on ${formatDate(run.createdAt.slice(0, 10))}.`
              : "No check has been run yet."}
          </p>
        </div>
        <RunCheckButton label={run ? "Check again" : "Check invoices"} />
      </div>

      {run && (
        <>
          <nav aria-label="Filter results" className="mt-8 border-b border-line">
            <ul className="flex flex-wrap">
              {tab("attention", "To fix", attentionCount)}
              {(["qualifies", "below_slab", "not_evaluated"] as LineStatus[]).map((s) => tab(s, STATUS_LABEL[s], counts.get(s) ?? 0))}
              {tab("all", "All", [...counts.values()].reduce((a, b) => a + b, 0))}
            </ul>
          </nav>

          {results.length === 0 ? (
            <p className="mt-6">{filter === "attention" ? "Nothing to fix: every discount given matches a confirmed scheme." : "No lines here."}</p>
          ) : (
            <div className="mt-4 font-sans">
              <div className={`${ROW} hidden border-b border-line py-2 text-sm font-medium text-ink-muted md:grid`}>
                <span>Invoice</span>
                <span>Item</span>
                <span className="text-right">Should be</span>
                <span className="text-right">Given</span>
                <span>What was found</span>
              </div>
              <ul>
                {results.map((r) => {
                  const stored = lineById.get(r.invoiceLineId);
                  if (!stored) return null;
                  const rule = r.ruleVersionId ? (ruleById.get(r.ruleVersionId) ?? null) : null;
                  return (
                    <li key={r.invoiceLineId} className={`${ROW} border-b border-line py-3`}>
                      <div>
                        <span className="font-semibold">{stored.line.voucherNo}</span>
                        <br />
                        <span className="text-sm text-ink-muted">
                          {stored.retailerName} · {formatDate(stored.line.date)}
                        </span>
                      </div>
                      <div className="text-sm">
                        {skuName.get(stored.line.skuId) ?? "Item"}
                        <br />
                        <span className="text-ink-muted">Qty {stored.line.quantity}</span>
                      </div>
                      <div className="tabular md:text-right">
                        <span className="text-sm text-ink-muted md:hidden">Should be </span>
                        {formatInr(r.expectedPaise)}
                      </div>
                      <div className="tabular md:text-right">
                        <span className="text-sm text-ink-muted md:hidden">Given </span>
                        {formatInr(r.givenPaise)}
                      </div>
                      <div className="text-sm">
                        <span className="font-semibold">{STATUS_LABEL[r.status]}</span>
                        {rule && <span className="text-ink-muted"> · {rule.schemeCode}</span>}
                        <br />
                        {explain({ result: { ...r, lineKey: "", clause: r.clause, detail: r.detail ?? undefined }, line: stored.line, retailer: stored.retailerName, rule })}
                        {r.clause?.quote && (
                          <blockquote className="mt-1 border-l-2 border-line pl-2 font-serif text-ink-muted">
                            {r.clause.quote} <span className="font-sans">· page {r.clause.page}</span>
                          </blockquote>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {total > PAGE && (
            <p className="mt-4 flex items-center gap-4 font-sans">
              {at > 0 && (
                <Link className="text-stamp" href={`/results?${show ? `show=${show}&` : ""}page=${Math.floor(at / PAGE)}`}>
                  Previous
                </Link>
              )}
              <span className="text-ink-muted">
                {at + 1} to {Math.min(at + PAGE, total)} of {total.toLocaleString("en-IN")}
              </span>
              {at + PAGE < total && (
                <Link className="text-stamp" href={`/results?${show ? `show=${show}&` : ""}page=${Math.floor(at / PAGE) + 2}`}>
                  Next
                </Link>
              )}
            </p>
          )}
        </>
      )}
    </main>
  );
}
