"use client";

import { useActionState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, CircleX, ShieldCheck } from "lucide-react";
import { DropzoneInput } from "@/components/desk/DropzoneInput";
import { StatusPill } from "@/components/desk/StatusPill";
import { hintClass, labelClass, textareaClass } from "@/components/field-styles";
import { ColumnFields, FileProblems } from "@/components/register/FileSummary";
import { submitTo } from "@/components/register/submit";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/format";
import { dailyAction, type DailyState } from "./actions";

function formatSignedDelta(variancePaise: number): string {
  const abs = formatInr(Math.abs(variancePaise));
  return variancePaise > 0 ? `+${abs}` : `-${abs}`;
}

export function DailyForm() {
  const [state, run, pending] = useActionState<DailyState, FormData>(dailyAction, null);
  const { summary, check } = state ?? {};
  const fix = check?.rows.filter((r) => r.attention) ?? [];
  const fine = check?.rows.filter((r) => !r.attention) ?? [];

  return (
    <form onSubmit={submitTo(run)} className="space-y-6">
      <section className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2">
          <DropzoneInput
            id="file"
            name="file"
            label="Today's invoices (CSV or Excel)"
            accept=".csv,.xlsx,text/csv"
            hint="Upload a Tally export or CSV/Excel file with one row per invoice line."
            disabled={pending}
          />
          <div className="flex flex-col space-y-2">
            <label htmlFor="paste" className={`${labelClass} block`}>
              Or paste rows, header included
            </label>
            <textarea
              id="paste"
              name="paste"
              rows={5}
              disabled={pending}
              placeholder="Voucher No, Date, Retailer, Item, Qty, Rate, Discount..."
              className={`${textareaClass} flex-1 font-sans text-sm`}
            />
            <p className={hintClass}>Paste tab- or comma-separated rows straight from Tally or Excel.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle/40 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" name="intent" value="check" disabled={pending}>
              {pending ? "Checking invoices" : "Check before dispatch"}
            </Button>
            {check && !state?.saved && (
              <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>
                Check and save these invoices
              </Button>
            )}
          </div>
          {check && (
            <p className="tabular font-sans text-sm text-ink-muted">
              {check.rows.length.toLocaleString("en-IN")} {check.rows.length === 1 ? "line" : "lines"} checked
            </p>
          )}
        </div>
      </section>

      {state?.error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-sheet border border-violation/25 bg-violation-tint px-4 py-3 font-sans text-sm text-violation"
        >
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      {state?.saved && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-sheet border border-ok/25 bg-ok-tint px-4 py-3 font-sans text-sm text-ok"
        >
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="tabular">
            Saved {state.saved.newLines.toLocaleString("en-IN")} lines in{" "}
            {state.saved.newVouchers.toLocaleString("en-IN")} invoices. They now count toward each retailer&apos;s
            month.
          </span>
        </div>
      )}

      {check && (
        <section
          aria-labelledby="fix-heading"
          className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
        >
          {fix.length === 0 ? (
            <div className="flex flex-col gap-3 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-ok-tint text-ok">
                  <ShieldCheck aria-hidden className="size-5" />
                </span>
                <div>
                  <h2 id="fix-heading" className="font-sans text-base font-semibold text-ink">
                    Nothing to fix
                  </h2>
                  <p className="mt-0.5 font-sans text-sm text-ink-muted">
                    Every discount on these {check.rows.length.toLocaleString("en-IN")}{" "}
                    {check.rows.length === 1 ? "line" : "lines"} matches a confirmed scheme.
                  </p>
                </div>
              </div>
              <StatusPill tone="ok" icon="check" label="Ready to dispatch" />
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3 border-b border-violation/20 bg-violation-tint/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex min-w-0 items-start gap-3">
                  <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-violation" />
                  <div className="min-w-0">
                    <h2 id="fix-heading" className="font-sans text-base font-semibold text-ink">
                      Fix before dispatch: {fix.length} {fix.length === 1 ? "line" : "lines"}
                    </h2>
                    {check.excessPaise > 0 && (
                      <p className="mt-0.5 font-sans text-sm text-violation">
                        <strong className="tabular font-semibold">{formatInr(check.excessPaise)}</strong> more than the
                        schemes allow would go out on these invoices.
                      </p>
                    )}
                  </div>
                </div>
                {check.excessPaise > 0 && (
                  <div className="shrink-0 sm:text-right">
                    <span className="block font-sans text-sm text-ink-muted">Unclaimable excess</span>
                    <span className="tabular font-sans text-base font-bold text-violation">
                      +{formatInr(check.excessPaise)}
                    </span>
                  </div>
                )}
              </div>

              <ul className="divide-y divide-line">
                {fix.map((r, i) => (
                  <li key={`${r.voucherNo}-${r.item}-${i}`} className="space-y-3 px-5 py-4 sm:px-6">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill tone="violation" icon="alert" label={r.status} />
                          {r.schemeCode && (
                            <span className="font-sans text-sm font-semibold text-ink-muted">{r.schemeCode}</span>
                          )}
                        </div>
                        <p className="font-sans text-base font-semibold text-ink">
                          {r.voucherNo} · {r.retailer}
                        </p>
                        <p className="font-sans text-sm text-ink-muted">
                          {r.item} · <span className="tabular">Qty {r.quantity.toLocaleString("en-IN")}</span>
                        </p>
                      </div>

                      <dl className="grid shrink-0 grid-cols-3 gap-4 border-t border-line pt-2.5 font-sans text-sm md:border-t-0 md:pt-0 md:text-right">
                        <div>
                          <dt className="text-ink-muted">Should be</dt>
                          <dd className="tabular font-semibold text-ink">{formatInr(r.expectedPaise)}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-muted">Given</dt>
                          <dd className="tabular font-semibold text-ink">{formatInr(r.givenPaise)}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-muted">Difference</dt>
                          <dd
                            className={`tabular font-bold ${
                              r.variancePaise > 0
                                ? "text-violation"
                                : r.variancePaise < 0
                                  ? "text-check"
                                  : "text-ink"
                            }`}
                          >
                            {r.variancePaise === 0 ? formatInr(0) : formatSignedDelta(r.variancePaise)}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <p className="font-sans text-sm text-ink">{r.text}</p>

                    {r.quote && (
                      <blockquote className="border-l-2 border-highlighter bg-surface-subtle/60 px-3.5 py-2.5 font-serif text-sm text-ink">
                        <span>{r.quote}</span>
                        {r.page !== null && (
                          <span className="ml-1.5 font-sans text-ink-muted">· page {r.page}</span>
                        )}
                      </blockquote>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {fine.length > 0 && (
            <details className="group border-t border-line">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 bg-surface-subtle/40 px-5 py-3 font-sans text-sm font-semibold text-stamp transition-[background-color] duration-[160ms] hover:bg-surface-subtle sm:px-6 [&::-webkit-details-marker]:hidden">
                <span className="tabular">
                  {fine.length.toLocaleString("en-IN")} {fine.length === 1 ? "line is" : "lines are"} fine
                </span>
                <ChevronDown
                  aria-hidden
                  className="size-4 shrink-0 transition-transform duration-[160ms] group-open:rotate-180"
                />
              </summary>
              <ul className="divide-y divide-line border-t border-line font-sans text-sm">
                {fine.map((r, i) => (
                  <li
                    key={`${r.voucherNo}-${r.item}-${i}`}
                    className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 sm:px-6"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-ink">{r.voucherNo}</span>
                      <span className="text-ink-muted">
                        {" "}
                        · {r.retailer} · {r.item}
                      </span>
                      <p className="text-ink-muted">{r.text}</p>
                    </div>
                    <span className="tabular shrink-0 font-semibold text-ok">{formatInr(r.givenPaise)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {summary && !check && (
        <div className="divide-y divide-line overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]">
          <div className="p-5 sm:p-6">
            <ColumnFields summary={summary} />
          </div>
          {(summary.issues.total > 0 ||
            summary.unmatched.total > 0 ||
            summary.warningCount > 0 ||
            summary.skippedVouchers > 0) && (
            <div className="space-y-4 p-5 sm:p-6">
              <FileProblems summary={summary} />
            </div>
          )}
        </div>
      )}
    </form>
  );
}
