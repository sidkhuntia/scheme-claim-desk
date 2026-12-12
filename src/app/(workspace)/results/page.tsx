import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ClipboardCheck, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { RunCheckButton } from "@/components/RunCheckButton";
import { Button } from "@/components/ui/button";
import type { LineStatus } from "@/engine";
import {
  countResults,
  loadCatalogueSkus,
  loadConfirmedRules,
  loadLatestRun,
  loadLinesByIds,
  loadResultPage,
} from "@/imports/store";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { explain } from "@/results/explain";
import { ATTENTION, STATUS_LABEL } from "@/results/labels";

export const metadata: Metadata = { title: "Results | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const PAGE = 50;
const STATUSES = Object.keys(STATUS_LABEL) as LineStatus[];

const DESKTOP_ROW = "xl:grid xl:grid-cols-[minmax(0,11.5rem)_minmax(0,10.5rem)_6.75rem_6.75rem_minmax(0,1fr)] xl:gap-x-5";

function statusMeta(status: LineStatus): { tone: StatusTone; icon?: StatusIcon } {
  switch (status) {
    case "qualifies":
      return { tone: "ok", icon: "check" };
    case "below_slab":
      return { tone: "neutral", icon: "clock" };
    case "benefit_mismatch":
      return { tone: "violation", icon: "alert" };
    case "outside_window":
      return { tone: "violation", icon: "error" };
    case "sku_not_covered":
      return { tone: "check", icon: "alert" };
    case "not_evaluated":
      return { tone: "neutral" };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function formatSignedVariance(variancePaise: number): string {
  const abs = formatInr(Math.abs(variancePaise));
  return variancePaise > 0 ? `+${abs}` : `-${abs}`;
}

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; page?: string }>;
}) {
  await requireTenant();
  const { show, page } = await searchParams;
  const db = await userClient();
  const run = await loadLatestRun(db);
  const counts = run ? await countResults(db, run.id) : new Map<string, number>();
  const attentionCount = ATTENTION.reduce((n, s) => n + (counts.get(s) ?? 0), 0);

  const shown: readonly LineStatus[] =
    show === "all" ? STATUSES : STATUSES.includes(show as LineStatus) ? [show as LineStatus] : ATTENTION;
  const filter = show === "all" || STATUSES.includes(show as LineStatus) ? (show as string) : "attention";
  const at = Math.max(0, (Number(page) || 1) - 1) * PAGE;
  const results = run ? await loadResultPage(db, run.id, shown, at, PAGE) : [];
  const total = shown.reduce((n, s) => n + (counts.get(s) ?? 0), 0);
  const allCount = [...counts.values()].reduce((a, b) => a + b, 0);

  const [lines, catalogue, rules] = results.length
    ? await Promise.all([
        loadLinesByIds(
          db,
          results.map((r) => r.invoiceLineId),
        ),
        loadCatalogueSkus(db),
        loadConfirmedRules(db),
      ])
    : [[], [], []];
  const lineById = new Map(lines.map((l) => [l.id, l]));
  const skuName = new Map(catalogue.map((c) => [c.id, c.name]));
  const ruleById = new Map(rules.map((r) => [r.versionId, r]));

  const tab = (key: string, label: string, n: number) => {
    const active = filter === key;
    return (
      <li key={key} className="shrink-0">
        <Link
          href={key === "attention" ? "/results" : `/results?show=${key}`}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2 border-b-2 px-3.5 font-sans text-sm whitespace-nowrap no-underline transition-[color,border-color,background-color] duration-[160ms] ${
            active
              ? "border-stamp bg-stamp-tint/50 font-semibold text-stamp"
              : "border-transparent text-ink-muted hover:bg-surface-subtle/60 hover:text-ink"
          }`}
        >
          <span>{label}</span>
          <span
            className={`tabular text-sm ${
              active ? "text-stamp" : key === "attention" && n > 0 ? "font-semibold text-violation" : "text-ink-muted"
            }`}
          >
            {n.toLocaleString("en-IN")}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Results"
        description={
          run
            ? `Checked ${run.lineCount.toLocaleString("en-IN")} invoice lines on ${formatDate(run.createdAt.slice(0, 10))}.`
            : "No check has been run yet. Run a check after importing invoices and confirming brand schemes."
        }
        actions={<RunCheckButton label={run ? "Check again" : "Check invoices"} />}
      />

      {!run ? (
        <EmptyState
          icon={<ClipboardCheck aria-hidden className="size-5" />}
          title="No check has been run yet"
          description="Import your sales register and confirm your schemes first, then run a check to compare every invoice line against the circular rules."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/invoices">Go to Invoices</Link>
            </Button>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]">
          <nav aria-label="Filter results" className="overflow-x-auto border-b border-line bg-sheet">
            <ul className="flex min-w-max px-2 sm:px-3">
              {tab("attention", "To fix", attentionCount)}
              {(["qualifies", "below_slab", "not_evaluated"] as LineStatus[]).map((s) =>
                tab(s, STATUS_LABEL[s], counts.get(s) ?? 0),
              )}
              {tab("all", "All", allCount)}
            </ul>
          </nav>

          {results.length === 0 ? (
            <div className="px-5 py-10 text-center font-sans sm:px-6">
              {filter === "attention" ? (
                <>
                  <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-control bg-ok-tint text-ok">
                    <ShieldCheck aria-hidden className="size-5" />
                  </div>
                  <p className="text-base font-semibold text-ink">Nothing to fix</p>
                  <p className="mt-1 text-sm text-ink-muted">
                    Every discount given matches a confirmed scheme.
                  </p>
                </>
              ) : (
                <p className="text-sm text-ink-muted">No invoice lines in this view.</p>
              )}
            </div>
          ) : (
            <>
              <div
                className={`${DESKTOP_ROW} hidden border-b border-line bg-surface-subtle px-6 py-3 font-sans text-sm font-semibold text-ink-muted`}
              >
                <span>Invoice</span>
                <span>Item</span>
                <span className="text-right">Should be</span>
                <span className="text-right">Given</span>
                <span>What was found</span>
              </div>

              <ul className="divide-y divide-line font-sans">
                {results.map((r) => {
                  const stored = lineById.get(r.invoiceLineId);
                  if (!stored) return null;
                  const rule = r.ruleVersionId ? (ruleById.get(r.ruleVersionId) ?? null) : null;
                  const badge = statusMeta(r.status);
                  const hasVariance = r.variancePaise !== 0;
                  const varianceClass =
                    r.variancePaise > 0 ? "text-violation" : r.variancePaise < 0 ? "text-check" : "text-ink-muted";

                  return (
                    <li
                      key={r.invoiceLineId}
                      className={`${DESKTOP_ROW} space-y-3 px-5 py-4 transition-[background-color] duration-[160ms] hover:bg-surface-subtle/30 sm:px-6 xl:space-y-0`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{stored.line.voucherNo}</p>
                        <p className="mt-0.5 text-sm text-ink-muted">
                          {stored.retailerName} · <span className="tabular">{formatDate(stored.line.date)}</span>
                        </p>
                      </div>

                      <div className="min-w-0 text-sm">
                        <p className="font-medium text-ink">{skuName.get(stored.line.skuId) ?? "Item"}</p>
                        <p className="tabular mt-0.5 text-ink-muted">
                          Qty {stored.line.quantity.toLocaleString("en-IN")}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 border-y border-line py-2.5 text-sm sm:grid-cols-3 xl:contents xl:border-y-0 xl:py-0">
                        <div className="xl:text-right">
                          <span className="block text-ink-muted xl:hidden">Should be</span>
                          <span className="tabular font-semibold text-ink">{formatInr(r.expectedPaise)}</span>
                        </div>
                        <div className="xl:text-right">
                          <span className="block text-ink-muted xl:hidden">Given</span>
                          <span className="tabular block font-semibold text-ink">{formatInr(r.givenPaise)}</span>
                          {hasVariance && (
                            <span className={`tabular mt-0.5 hidden text-sm font-semibold xl:block ${varianceClass}`}>
                              {formatSignedVariance(r.variancePaise)}
                            </span>
                          )}
                        </div>
                        {hasVariance && (
                          <div className="xl:hidden">
                            <span className="block text-ink-muted">Difference</span>
                            <span className={`tabular font-semibold ${varianceClass}`}>
                              {formatSignedVariance(r.variancePaise)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 space-y-2 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill tone={badge.tone} icon={badge.icon} label={STATUS_LABEL[r.status]} />
                          {rule && <span className="font-semibold text-ink-muted">{rule.schemeCode}</span>}
                        </div>
                        <p className="text-ink">
                          {explain({
                            result: { ...r, lineKey: "", clause: r.clause, detail: r.detail ?? undefined },
                            line: stored.line,
                            retailer: stored.retailerName,
                            rule,
                          })}
                        </p>
                        {r.clause?.quote && (
                          <blockquote className="border-l-2 border-highlighter bg-surface-subtle/60 px-3 py-2 font-serif text-sm text-ink">
                            <span>{r.clause.quote}</span>
                            <span className="ml-1.5 font-sans text-ink-muted">· page {r.clause.page}</span>
                          </blockquote>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {total > PAGE && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle/40 px-5 py-3 font-sans text-sm sm:px-6">
              <p className="tabular text-ink-muted">
                Showing {(at + 1).toLocaleString("en-IN")} to {Math.min(at + PAGE, total).toLocaleString("en-IN")} of{" "}
                {total.toLocaleString("en-IN")}
              </p>
              <div className="flex items-center gap-2">
                {at > 0 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/results?${show ? `show=${show}&` : ""}page=${Math.floor(at / PAGE)}`}>
                      <ChevronLeft aria-hidden className="size-4" />
                      Previous
                    </Link>
                  </Button>
                )}
                {at + PAGE < total && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/results?${show ? `show=${show}&` : ""}page=${Math.floor(at / PAGE) + 2}`}>
                      Next
                      <ChevronRight aria-hidden className="size-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
