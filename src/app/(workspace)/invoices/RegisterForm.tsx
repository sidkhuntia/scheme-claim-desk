"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, CheckCircle2, CircleX, Info, Sparkles } from "lucide-react";
import { DropzoneInput } from "@/components/desk/DropzoneInput";
import { StatusPill } from "@/components/desk/StatusPill";
import { ColumnFields, FilePreview, FileProblems } from "@/components/register/FileSummary";
import { Stepper } from "@/components/register/Stepper";
import { importStep } from "@/imports/steps";
import { formatDate } from "@/lib/format";
import { submitTo } from "@/components/register/submit";
import { Button } from "@/components/ui/button";
import { registerAction, type RegisterState } from "./actions";

export function RegisterForm() {
  const [state, run, pending] = useActionState<RegisterState, FormData>(registerAction, null);
  const summary = state?.summary;
  const canImport = Boolean(summary?.ready && !state?.imported);
  const hasProblems = Boolean(
    summary &&
      (summary.issues.total > 0 ||
        summary.unmatched.total > 0 ||
        summary.warningCount > 0 ||
        summary.skippedVouchers > 0),
  );

  const step = importStep({
    checked: Boolean(summary),
    mappingProblem: Boolean(summary?.mappingProblem),
    needsFixing: hasProblems,
    ready: Boolean(summary?.ready),
    imported: Boolean(state?.imported),
  });

  return (
    <form onSubmit={submitTo(run)} className="space-y-6">
      <Stepper step={step} />

      <section className="panel overflow-hidden">
        <div className="p-5 sm:p-6">
          <DropzoneInput
            id="file"
            name="file"
            label="Sales register (CSV or Excel)"
            accept=".csv,.xlsx,text/csv"
            hint="A sales register export from your billing software, with one row per invoice line. Importing a file again, or an overlapping one, never duplicates an invoice."
            required
            disabled={pending}
          />
          <input type="hidden" name="version" value={state?.version ?? 0} />
        </div>

        {summary?.mappingProblem && (
          <p className="px-5 py-3 text-sm text-ink-secondary">
            AI suggestions send column headings and up to eight sample rows to OpenRouter and its provider. You can select the columns manually instead.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle/40 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="submit"
              name="intent"
              value="check"
              variant={canImport ? "outline" : "default"}
              disabled={pending}
            >
              {pending ? "Reading file" : summary ? "Check again" : "Check file"}
            </Button>
            {summary?.mappingProblem && (
              <Button type="submit" name="intent" value="suggest" variant="outline" disabled={pending}>
                <Sparkles aria-hidden className="size-4" />
                Ask AI to suggest columns
              </Button>
            )}
            {canImport && summary && (
              <Button type="submit" name="intent" value="import" disabled={pending}>
                Import {summary.lineCount.toLocaleString("en-IN")} lines
              </Button>
            )}
          </div>

          {summary && !state?.imported && (
            <StatusPill
              tone={summary.ready ? "ok" : "check"}
              icon={summary.ready ? "check" : "alert"}
              label={summary.ready ? "Ready to import" : "Review required"}
            />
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

      {state?.notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-sheet border border-stamp/20 bg-stamp-tint px-4 py-3 font-sans text-sm text-ink"
        >
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-stamp" />
          <span>{state.notice}</span>
        </div>
      )}

      {state?.imported && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-sheet border border-ok/25 bg-ok-tint px-4 py-3.5 font-sans text-sm text-ok sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="tabular">
              Imported {state.imported.newLines.toLocaleString("en-IN")} lines in{" "}
              {state.imported.newVouchers.toLocaleString("en-IN")} new{" "}
              {state.imported.newVouchers === 1 ? "invoice" : "invoices"}.
              {state.imported.existingVouchers > 0 &&
                ` ${state.imported.existingVouchers.toLocaleString("en-IN")} invoices were already there and were left as they are.`}
            </span>
          </div>
          <Link
            href="/results"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 font-semibold text-stamp no-underline hover:underline"
          >
            <span>Check them against your schemes</span>
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      )}

      {summary && (
        <div
          key={state?.version ?? 0}
          className="panel divide-y divide-line overflow-hidden"
        >
          <div className="p-5 sm:p-6">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 font-sans text-sm sm:grid-cols-4">
              <div className="col-span-2 min-w-0">
                <dt className="meta">File</dt>
                <dd title={summary.fileName} className="truncate font-semibold text-ink">
                  {summary.fileName}
                </dd>
              </div>
              <div>
                <dt className="meta">Lines</dt>
                <dd className="tabular font-semibold text-ink">{summary.lineCount.toLocaleString("en-IN")}</dd>
              </div>
              <div>
                <dt className="meta">Invoices</dt>
                <dd className="tabular font-semibold text-ink">{summary.voucherCount.toLocaleString("en-IN")}</dd>
              </div>
              {summary.from && summary.to && (
                <div className="col-span-2">
                  <dt className="meta">Dates</dt>
                  <dd className="tabular font-semibold text-ink">
                    {formatDate(summary.from)} to {formatDate(summary.to)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <div className="p-5 sm:p-6">
            <ColumnFields summary={summary} />
          </div>
          {summary.lineCount > 0 && (
            <div className="p-5 sm:p-6">
              <FilePreview summary={summary} />
            </div>
          )}
          {hasProblems && (
            <div className="p-5 sm:p-6">
              <FileProblems summary={summary} />
            </div>
          )}
        </div>
      )}
    </form>
  );
}
