import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ClipboardCheck, FileSearch, Info, SearchX, ShieldCheck } from "lucide-react";
import { loadVersionInfo } from "@/claims/store";
import { LastEvaluationStatus } from "@/components/dashboard/LastEvaluationStatus";
import { EmptyState } from "@/components/desk/EmptyState";
import { Money } from "@/components/desk/Money";
import { PageHeader } from "@/components/desk/PageHeader";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { EvidenceDrawer } from "@/components/evidence/EvidenceDrawer";
import { EvidenceLink } from "@/components/evidence/EvidenceLink";
import { controlClass, labelClass } from "@/components/field-styles";
import { RunCheckButton } from "@/components/RunCheckButton";
import { Button } from "@/components/ui/button";
import type { LineStatus } from "@/engine";
import { loadCatalogueSkus, loadLatestRun, loadLinesByIds } from "@/imports/store";
import { userClient } from "@/lib/db";
import { formatCount, formatShortDate } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { loadEvidence } from "@/results/evidence";
import { STATUS_LABEL } from "@/results/labels";
import { hasFilters, PAGE_SIZE, parseResultsParams, resultsHref, VIEW_LABEL, VIEWS } from "@/results/params";
import { loadFacets, queryResults } from "@/results/query";
import { loadWorkspaceState } from "@/workspace/facts";
import { evaluationFreshness } from "@/workspace/freshness";

export const metadata: Metadata = { title: "Invoice review | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const STATUSES = Object.keys(STATUS_LABEL) as LineStatus[];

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

export default async function ResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireTenant();
  const p = parseResultsParams(await searchParams);
  const db = await userClient();
  const run = await loadLatestRun(db);
  const state = await loadWorkspaceState(db);
  const freshness = evaluationFreshness(state.freshnessFacts);

  const [data, facets, versions, catalogue] = run
    ? await Promise.all([queryResults(db, run.id, p), loadFacets(db), loadVersionInfo(db), loadCatalogueSkus(db)])
    : [null, { brands: [], schemes: [] }, new Map(), []];
  const results = data?.rows ?? [];
  const stored = results.length ? await loadLinesByIds(db, results.map((r) => r.invoiceLineId)) : [];
  const lineById = new Map(stored.map((s) => [s.id, s]));
  const skuName = new Map(catalogue.map((c) => [c.id, c.name]));
  const evidence = run && p.evidence ? await loadEvidence(db, p.evidence) : null;

  const total = data?.total ?? 0;
  const first = (p.page - 1) * PAGE_SIZE;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = hasFilters(p);
  const href = (change: Parameters<typeof resultsHref>[1]) => resultsHref(p, { evidence: null, ...change });

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Invoice review"
        description={
          run
            ? "Every invoice line from the latest check. Open a line to see how it was judged and what the circular says."
            : "Run a check after importing invoices and confirming brand schemes."
        }
        actions={<RunCheckButton label={run ? "Check again" : "Check invoices"} />}
      />

      {run && freshness.state === "stale" && <LastEvaluationStatus run={{ createdAt: run.createdAt, lineCount: run.lineCount }} freshness={freshness} />}

      {p.evidence && !evidence && run && (
        <p role="status" className="flex items-start gap-2 rounded-control border border-check/25 bg-check-tint px-3 py-2.5 text-sm text-check">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            That invoice line is not in the latest check, so no evidence can be shown.{" "}
            <Link href={href({})} className="font-semibold underline">
              Dismiss
            </Link>
          </span>
        </p>
      )}

      {!run ? (
        <EmptyState
          icon={<ClipboardCheck aria-hidden className="size-5" />}
          title="No check has been run yet"
          description="Import your sales register and confirm your schemes, then run a check to compare every invoice line with the circular rules."
          action={
            <Button asChild variant="outline">
              <Link href="/invoices">Go to the sales register</Link>
            </Button>
          }
        />
      ) : (
        <section className="panel overflow-hidden">
          <form method="get" action="/results" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] lg:items-end">
            <input type="hidden" name="view" value={p.view} />
            <div className="space-y-1.5">
              <label htmlFor="q" className={labelClass}>
                Search invoice or retailer
              </label>
              <input id="q" name="q" type="search" defaultValue={p.q} maxLength={60} placeholder="INV-2291 or Sharma" className={controlClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand" className={labelClass}>
                Brand
              </label>
              <select id="brand" name="brand" defaultValue={p.brand ?? ""} className={controlClass}>
                <option value="">All brands</option>
                {facets.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="scheme" className={labelClass}>
                Scheme
              </label>
              <select id="scheme" name="scheme" defaultValue={p.scheme ?? ""} className={controlClass}>
                <option value="">All schemes</option>
                {facets.schemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="status" className={labelClass}>
                Status
              </label>
              <select id="status" name="status" defaultValue={p.status ?? ""} className={controlClass}>
                <option value="">Any status</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-1">
              <Button type="submit" size="lg" className="md:h-[38px]">
                Apply
              </Button>
              {filtered && (
                <Link href={resultsHref(p, { q: "", brand: null, scheme: null, status: null, page: 1, evidence: null })} className="inline-flex min-h-11 items-center text-sm font-semibold text-stamp no-underline hover:underline">
                  Clear filters
                </Link>
              )}
            </div>
          </form>

          <nav aria-label="Review views" className="overflow-x-auto border-b border-line">
            <ul className="flex min-w-max px-2">
              {VIEWS.map((v) => {
                const active = p.view === v;
                const n = data?.counts[v] ?? 0;
                return (
                  <li key={v}>
                    <Link
                      href={href({ view: v, page: 1 })}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm whitespace-nowrap no-underline transition-[color,border-color,background-color] duration-[140ms] ${
                        active ? "border-stamp font-semibold text-stamp" : "border-transparent font-medium text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {VIEW_LABEL[v]}
                      <span className={`tabular text-xs ${v === "attention" && n > 0 && !active ? "font-semibold text-violation" : ""}`}>{formatCount(n)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {results.length === 0 ? (
            <div className="px-5 py-12 text-center sm:px-6">
              <div className={`mx-auto mb-3 flex size-10 items-center justify-center rounded-control ${filtered ? "bg-surface-subtle text-ink-secondary" : "bg-ok-tint text-ok"}`}>
                {filtered ? <SearchX aria-hidden className="size-5" /> : p.view === "attention" ? <ShieldCheck aria-hidden className="size-5" /> : <FileSearch aria-hidden className="size-5" />}
              </div>
              <p className="section-title">{filtered ? "No lines match these filters" : p.view === "attention" ? "Nothing needs attention" : "No lines in this view"}</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-ink-secondary">
                {filtered ? "Try a shorter search or clear a filter. Other tabs may hold matches." : p.view === "attention" ? "Every discount given matches a confirmed scheme." : "Nothing in the latest check falls in this view."}
              </p>
              {filtered && (
                <div className="mt-4 flex justify-center">
                  <Button asChild variant="outline">
                    <Link href={resultsHref(p, { q: "", brand: null, scheme: null, status: null, page: 1, evidence: null })}>Clear filters</Link>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th scope="col">Invoice</th>
                      <th scope="col">Retailer</th>
                      <th scope="col">Scheme</th>
                      <th scope="col" className="num">Given</th>
                      <th scope="col" className="num">Allowed</th>
                      <th scope="col" className="num">Variance</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="sr-only">Evidence</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r) => {
                      const s = lineById.get(r.invoiceLineId);
                      const meta = statusMeta(r.status);
                      const selected = p.evidence === r.invoiceLineId;
                      return (
                        <tr key={r.invoiceLineId} aria-selected={selected} className={selected ? "bg-stamp-tint" : undefined}>
                          <td>
                            <span className="block font-semibold whitespace-nowrap text-ink">{r.voucherNo}</span>
                            <span className="tabular block text-xs text-ink-faint">{s ? formatShortDate(s.line.date) : ""}</span>
                          </td>
                          <td className="max-w-[13rem]">
                            <span className="block truncate" title={s?.retailerName}>{s?.retailerName ?? "Retailer"}</span>
                            <span className="block truncate text-xs text-ink-faint">{s ? (skuName.get(s.line.skuId) ?? "Item") : ""}</span>
                          </td>
                          <td className="whitespace-nowrap text-ink-secondary">{r.ruleVersionId ? (versions.get(r.ruleVersionId)?.schemeCode ?? "—") : "—"}</td>
                          <td className="num"><Money paise={r.givenPaise} fixed /></td>
                          <td className="num"><Money paise={r.expectedPaise} fixed /></td>
                          <td className="num font-medium"><Money paise={r.variancePaise} fixed signed /></td>
                          <td className="max-w-[13rem]"><StatusPill tone={meta.tone} icon={meta.icon} label={STATUS_LABEL[r.status]} className="whitespace-normal py-1 text-left leading-snug" /></td>
                          <td className="text-right">
                            <EvidenceLink href={href({ evidence: r.invoiceLineId })} aria-label={`Open evidence for ${r.voucherNo}`} className="inline-flex min-h-9 items-center text-sm font-semibold text-stamp no-underline hover:underline">
                              Evidence
                            </EvidenceLink>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="divide-y divide-line md:hidden">
                {results.map((r) => {
                  const s = lineById.get(r.invoiceLineId);
                  const meta = statusMeta(r.status);
                  return (
                    <li key={r.invoiceLineId} aria-current={p.evidence === r.invoiceLineId ? "true" : undefined} className={`space-y-2.5 px-4 py-3 ${p.evidence === r.invoiceLineId ? "bg-stamp-tint" : ""}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{r.voucherNo}</p>
                          <p className="truncate text-sm text-ink-secondary">{s?.retailerName ?? "Retailer"}</p>
                          <p className="text-xs text-ink-faint">
                            {s ? <span className="tabular">{formatShortDate(s.line.date)}</span> : null}
                            {r.ruleVersionId && versions.get(r.ruleVersionId) ? ` · ${versions.get(r.ruleVersionId)!.schemeCode}` : ""}
                          </p>
                        </div>
                        <StatusPill tone={meta.tone} icon={meta.icon} label={STATUS_LABEL[r.status]} className="shrink-0" />
                      </div>
                      <dl className="grid grid-cols-3 gap-2 text-sm">
                        <div>
                          <dt className="text-xs text-ink-faint">Given</dt>
                          <dd><Money paise={r.givenPaise} /></dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-faint">Allowed</dt>
                          <dd><Money paise={r.expectedPaise} /></dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-faint">Variance</dt>
                          <dd className="font-medium"><Money paise={r.variancePaise} signed /></dd>
                        </div>
                      </dl>
                      <EvidenceLink href={href({ evidence: r.invoiceLineId })} aria-label={`Open evidence for ${r.voucherNo}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-stamp no-underline">
                        View evidence
                      </EvidenceLink>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {total > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle px-4 py-3 text-sm">
              <p className="tabular text-ink-secondary">
                Showing {formatCount(first + 1)} to {formatCount(Math.min(first + PAGE_SIZE, total))} of {formatCount(total)}
              </p>
              <div className="flex items-center gap-2">
                {p.page > 1 && (
                  <Button asChild variant="outline">
                    <Link href={href({ page: p.page - 1 })}>
                      <ChevronLeft aria-hidden className="size-4" />
                      Previous
                    </Link>
                  </Button>
                )}
                {p.page < lastPage && (
                  <Button asChild variant="outline">
                    <Link href={href({ page: p.page + 1 })}>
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

      {evidence && <EvidenceDrawer view={evidence} closeHref={resultsHref(p, { evidence: null })} />}
    </main>
  );
}
