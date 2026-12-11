"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass, labelClass } from "@/components/field-styles";
import { ColumnFields, FilePreview, FileProblems } from "@/components/register/FileSummary";
import { submitTo } from "@/components/register/submit";
import { registerAction, type RegisterState } from "./actions";

export function RegisterForm() {
  const [state, run, pending] = useActionState<RegisterState, FormData>(registerAction, null);
  const summary = state?.summary;
  return (
    <form onSubmit={submitTo(run)} className="space-y-6">
      <div className="space-y-2">
        <label htmlFor="file" className={`${labelClass} block`}>
          Sales register (CSV or Excel)
        </label>
        <input id="file" name="file" type="file" accept=".csv,.xlsx,text/csv" required className={controlClass} />
        <p className="font-sans text-sm text-ink-muted">
          A Tally sales register export, or any file with one row per invoice line. Importing a file again, or an overlapping one, never duplicates an invoice.
        </p>
      </div>
      <input type="hidden" name="version" value={state?.version ?? 0} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="check" variant={summary ? "outline" : "default"} disabled={pending}>
          {pending ? "Reading" : summary ? "Check again" : "Check file"}
        </Button>
        {summary?.mappingProblem && (
          <Button type="submit" name="intent" value="suggest" variant="outline" disabled={pending}>
            Ask AI to suggest columns
          </Button>
        )}
        {summary?.ready && !state?.imported && (
          <Button type="submit" name="intent" value="import" disabled={pending}>
            Import {summary.lineCount.toLocaleString("en-IN")} lines
          </Button>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="font-sans text-violation">
          {state.error}
        </p>
      )}
      {state?.notice && <p className="font-sans text-ink-muted">{state.notice}</p>}
      {state?.imported && (
        <p role="status" className="font-sans text-ok">
          Imported {state.imported.newLines.toLocaleString("en-IN")} lines in {state.imported.newVouchers.toLocaleString("en-IN")} new invoices.
          {state.imported.existingVouchers > 0 && ` ${state.imported.existingVouchers.toLocaleString("en-IN")} invoices were already there and were left as they are.`}{" "}
          <Link href="/results" className="text-stamp">
            Check them against your schemes
          </Link>
        </p>
      )}

      {summary && (
        <div key={state?.version ?? 0} className="space-y-6">
          <ColumnFields summary={summary} />
          <FilePreview summary={summary} />
          <FileProblems summary={summary} />
        </div>
      )}
    </form>
  );
}
