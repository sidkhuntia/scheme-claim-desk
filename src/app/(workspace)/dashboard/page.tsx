import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, FileCheck2, FileSpreadsheet, FileText } from "lucide-react";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadDashboard } from "@/claims/store";
import { monthLabel } from "@/claims/types";
import { PageHeader } from "@/components/desk/PageHeader";
import { StatusPill } from "@/components/desk/StatusPill";
import { Button } from "@/components/ui/button";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";

export const metadata: Metadata = { title: "Dashboard | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { tenant } = await requireTenant();
  const { run, figs, brandNames, claims, versions, attention } = await loadDashboard(await userClient());
  const today = istDateOf(new Date());
  const { total } = figs;
  const due = claims
    .map((c) => ({ c, state: deadlineState(c.deadline, c.status, today) }))
    .filter((x) => x.state.kind === "soon" || x.state.kind === "passed");
  const brandRows = [...figs.byBrand.entries()].sort((a, b) => b[1].notYetClaimed - a[1].notYetClaimed);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title={tenant.name}
        description={
          run
            ? `Last checked ${run.lineCount.toLocaleString("en-IN")} invoice lines on ${formatDate(run.createdAt.slice(0, 10))}.`
            : "Set up your circulars and sales register to track claimable scheme money."
        }
        actions={
          run ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/results">View latest results</Link>
            </Button>
          ) : undefined
        }
      />

      {!run ? (
        <section
          aria-labelledby="onboarding-heading"
          className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
        >
          <div className="border-b border-line px-5 py-5 sm:px-6">
            <h2 id="onboarding-heading" className="font-sans text-base font-semibold text-ink">
              Nothing has been checked yet
            </h2>
            <p className="mt-1 max-w-2xl font-sans text-sm text-ink-muted">
              Complete these three steps once to see how much brands owe you and catch billing mistakes before dispatch.
            </p>
          </div>
          <ol className="divide-y divide-line font-sans">
            <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex min-w-0 items-start gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-stamp">
                  <FileText aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-ink">Add each brand&apos;s scheme circular</p>
                  <p className="text-sm text-ink-muted">
                    Upload the PDF or photo, verify every quoted rule, and confirm it.
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="w-full shrink-0 sm:w-auto">
                <Link href="/schemes">
                  Go to Schemes
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </Button>
            </li>
            <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex min-w-0 items-start gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-ink-muted">
                  <FileSpreadsheet aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-ink">Import your sales register</p>
                  <p className="text-sm text-ink-muted">
                    Upload a Tally CSV or Excel export so every invoice line can be matched to your catalogue.
                  </p>
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full shrink-0 sm:w-auto">
                <Link href="/invoices">Import invoices</Link>
              </Button>
            </li>
            <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex min-w-0 items-start gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-ink-muted">
                  <FileCheck2 aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-ink">Check the invoices and build claims</p>
                  <p className="text-sm text-ink-muted">
                    Run a deterministic check against confirmed schemes, then build brand-ready claims.
                  </p>
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full shrink-0 sm:w-auto">
                <Link href="/results">Open Results</Link>
              </Button>
            </li>
          </ol>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="open"
            className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
          >
            <div className="flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6">
              <div className="min-w-0 space-y-1.5">
                <h2 id="open" className="font-sans text-sm font-semibold text-ink-muted">
                  Not yet claimed
                </h2>
                <p
                  className={`tabular font-sans text-4xl font-bold tracking-tight sm:text-5xl ${
                    total.notYetClaimed > 0 ? "text-stamp" : "text-ok"
                  }`}
                >
                  {formatInr(total.notYetClaimed)}
                </p>
                <p className="max-w-xl font-sans text-base text-ink-muted">
                  {total.notYetClaimed > 0
                    ? "Brands owe you this for discounts you gave, and no filed claim has it yet."
                    : "Everything the schemes say you can claim is in a filed claim."}
                </p>
              </div>
              <div className="shrink-0">
                {total.notYetClaimed > 0 ? (
                  <Button asChild className="w-full sm:w-auto">
                    <Link href="/claims">
                      Build and file claims
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </Button>
                ) : (
                  <Button asChild variant="outline" className="w-full sm:w-auto">
                    <Link href="/claims">View claims</Link>
                  </Button>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-2 border-t border-line bg-surface-subtle/40 font-sans lg:grid-cols-4">
              <div className="border-r border-b border-line px-5 py-4 sm:px-6 lg:border-b-0">
                <dt className="text-sm text-ink-muted">Owed by brands, all schemes</dt>
                <dd className="tabular mt-1 text-base font-bold text-ink">{formatInr(total.owed)}</dd>
              </div>
              <div className="border-b border-line px-5 py-4 sm:px-6 lg:border-r lg:border-b-0">
                <dt className="text-sm text-ink-muted">Claimed (filed)</dt>
                <dd className="tabular mt-1 text-base font-bold text-ink">{formatInr(total.claimed)}</dd>
              </div>
              <div className="border-r border-line px-5 py-4 sm:px-6">
                <dt className="text-sm text-ink-muted">Paid so far</dt>
                <dd className="tabular mt-1 text-base font-bold text-ok">{formatInr(total.settled)}</dd>
              </div>
              <div className="px-5 py-4 sm:px-6">
                <dt className="text-sm text-ink-muted">Short paid</dt>
                <dd
                  className={`tabular mt-1 text-base font-bold ${
                    total.shortPaid > 0 ? "text-violation" : "text-ink"
                  }`}
                >
                  {formatInr(total.shortPaid)}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="brands"
            className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
              <h2 id="brands" className="font-sans text-base font-semibold text-ink">
                By brand
              </h2>
              <p className="tabular font-sans text-sm text-ink-muted">
                {brandRows.length} {brandRows.length === 1 ? "brand" : "brands"}
              </p>
            </div>

            {brandRows.length === 0 ? (
              <p className="px-5 py-6 font-sans text-sm text-ink-muted sm:px-6">
                No brand claim figures are available for this check run yet.
              </p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full font-sans text-sm">
                    <thead>
                      <tr className="border-b border-line bg-surface-subtle text-left text-ink-muted">
                        <th scope="col" className="py-3 pr-4 pl-6 font-semibold">
                          Brand
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold">
                          Not yet claimed
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold">
                          Owed
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold">
                          Claimed
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold">
                          Paid
                        </th>
                        <th scope="col" className="py-3 pr-6 pl-4 text-right font-semibold">
                          Short paid
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {brandRows.map(([brandId, f]) => (
                        <tr key={brandId} className="transition-[background-color] duration-[160ms] hover:bg-surface-subtle/40">
                          <td className="py-3.5 pr-4 pl-6 font-semibold text-ink">
                            {brandNames.get(brandId) ?? "Brand"}
                          </td>
                          <td
                            className={`tabular px-4 py-3.5 text-right font-semibold ${
                              f.notYetClaimed > 0 ? "text-stamp" : "text-ink"
                            }`}
                          >
                            {formatInr(f.notYetClaimed)}
                          </td>
                          <td className="tabular px-4 py-3.5 text-right text-ink">{formatInr(f.owed)}</td>
                          <td className="tabular px-4 py-3.5 text-right text-ink">{formatInr(f.claimed)}</td>
                          <td className="tabular px-4 py-3.5 text-right text-ok">{formatInr(f.settled)}</td>
                          <td
                            className={`tabular py-3.5 pr-6 pl-4 text-right ${
                              f.shortPaid > 0 ? "font-semibold text-violation" : "text-ink-muted"
                            }`}
                          >
                            {formatInr(f.shortPaid)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="divide-y divide-line font-sans md:hidden">
                  {brandRows.map(([brandId, f]) => (
                    <li key={brandId} className="space-y-2.5 px-5 py-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 font-semibold text-ink">{brandNames.get(brandId) ?? "Brand"}</span>
                        <div className="shrink-0 text-right">
                          <span className="block text-sm text-ink-muted">Not yet claimed</span>
                          <span
                            className={`tabular text-base font-bold ${
                              f.notYetClaimed > 0 ? "text-stamp" : "text-ink"
                            }`}
                          >
                            {formatInr(f.notYetClaimed)}
                          </span>
                        </div>
                      </div>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                        <div className="flex justify-between gap-2">
                          <dt className="text-ink-muted">Owed</dt>
                          <dd className="tabular text-ink">{formatInr(f.owed)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-ink-muted">Claimed</dt>
                          <dd className="tabular text-ink">{formatInr(f.claimed)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-ink-muted">Paid</dt>
                          <dd className="tabular text-ok">{formatInr(f.settled)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-ink-muted">Short paid</dt>
                          <dd className={`tabular ${f.shortPaid > 0 ? "font-semibold text-violation" : "text-ink-muted"}`}>
                            {formatInr(f.shortPaid)}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {(due.length > 0 || attention > 0) && (
            <section
              aria-labelledby="todo"
              className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
            >
              <div className="flex items-center gap-2.5 border-b border-line px-5 py-4 sm:px-6">
                <AlertTriangle aria-hidden className="size-4 shrink-0 text-check" />
                <h2 id="todo" className="font-sans text-base font-semibold text-ink">
                  Needs your attention
                </h2>
              </div>
              <ul className="divide-y divide-line font-sans text-sm">
                {due.map(({ c, state }) => (
                  <li
                    key={c.id}
                    className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                      <StatusPill
                        tone={state.kind === "passed" ? "violation" : "check"}
                        icon={state.kind === "passed" ? "error" : "clock"}
                        label={deadlineText(state)}
                      />
                      <span className="font-semibold text-ink">
                        {versions.get(c.ruleVersionId)?.schemeCode ?? "Claim"} {monthLabel(c.period, c.part)}
                      </span>
                      {c.deadline && (
                        <span className="tabular text-ink-muted">Due {formatDate(c.deadline)}</span>
                      )}
                    </div>
                    <Link
                      href={`/claims/${c.id}`}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 font-semibold text-stamp no-underline hover:underline"
                    >
                      <span>Open claim</span>
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </li>
                ))}
                {attention > 0 && (
                  <li className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                      <StatusPill tone="violation" icon="alert" label="To fix" />
                      <span className="text-ink">
                        <strong className="tabular font-semibold">{attention.toLocaleString("en-IN")}</strong>{" "}
                        {attention === 1 ? "invoice line gives" : "invoice lines give"} a discount the schemes do not allow.
                      </span>
                    </div>
                    <Link
                      href="/results"
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 font-semibold text-stamp no-underline hover:underline"
                    >
                      <span>Review results</span>
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </li>
                )}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
