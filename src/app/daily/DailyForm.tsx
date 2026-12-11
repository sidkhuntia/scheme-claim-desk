"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass, labelClass, textareaClass } from "@/components/field-styles";
import { ColumnFields, FileProblems } from "@/components/register/FileSummary";
import { formatInr } from "@/lib/format";
import { submitTo } from "@/components/register/submit";
import { dailyAction, type DailyState } from "./actions";

export function DailyForm() {
  const [state, run, pending] = useActionState<DailyState, FormData>(dailyAction, null);
  const { summary, check } = state ?? {};
  const fix = check?.rows.filter((r) => r.attention) ?? [];
  const fine = check?.rows.filter((r) => !r.attention) ?? [];

  return (
    <form onSubmit={submitTo(run)} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="file" className={`${labelClass} block`}>
            Today&apos;s invoices (CSV or Excel)
          </label>
          <input id="file" name="file" type="file" accept=".csv,.xlsx,text/csv" className={controlClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="paste" className={`${labelClass} block`}>
            Or paste rows, header included
          </label>
          <textarea id="paste" name="paste" rows={3} className={textareaClass} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="check" disabled={pending}>
          {pending ? "Checking" : "Check before dispatch"}
        </Button>
        {check && !state?.saved && (
          <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>
            Check and save these invoices
          </Button>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="font-sans text-violation">
          {state.error}
        </p>
      )}
      {state?.saved && (
        <p role="status" className="font-sans text-ok">
          Saved {state.saved.newLines} lines in {state.saved.newVouchers} invoices. They now count toward each retailer&apos;s month.
        </p>
      )}

      {check && (
        <section aria-labelledby="fix-heading" className="space-y-3">
          <h2 id="fix-heading" className="font-sans text-xl font-bold">
            {fix.length === 0 ? "Nothing to fix" : `Fix before dispatch: ${fix.length} ${fix.length === 1 ? "line" : "lines"}`}
          </h2>
          {fix.length === 0 ? (
            <p>Every discount on these {check.rows.length} lines matches a confirmed scheme.</p>
          ) : (
            <>
              {check.excessPaise > 0 && <p className="font-sans text-ink-muted">{formatInr(check.excessPaise)} more than the schemes allow would go out on these invoices.</p>}
              <ul className="divide-y divide-line border-y border-line">
                {fix.map((r, i) => (
                  <li key={i} className="py-3">
                    <p className="font-sans font-semibold">
                      {r.voucherNo} · {r.retailer} <span className="font-normal text-ink-muted">· {r.item}, qty {r.quantity}</span>
                    </p>
                    <p className="mt-1">{r.text}</p>
                    <p className="mt-1 font-sans text-sm text-ink-muted">
                      Should be {formatInr(r.expectedPaise)}, given {formatInr(r.givenPaise)}
                      {r.schemeCode && ` · ${r.schemeCode}`}
                    </p>
                    {r.quote && (
                      <blockquote className="mt-1 border-l-2 border-line pl-2 text-sm text-ink-muted">
                        {r.quote} <span className="font-sans">· page {r.page}</span>
                      </blockquote>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {fine.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer font-sans text-stamp">{fine.length} lines are fine</summary>
              <ul className="mt-2 divide-y divide-line font-sans text-sm">
                {fine.map((r, i) => (
                  <li key={i} className="py-2">
                    {r.voucherNo} · {r.retailer} · {r.item}: <span className="text-ink-muted">{r.text}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {summary && !check && (
        <div className="space-y-6">
          <ColumnFields summary={summary} />
          <FileProblems summary={summary} />
        </div>
      )}
    </form>
  );
}
