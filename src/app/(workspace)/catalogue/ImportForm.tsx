"use client";

import { useActionState } from "react";
import { AlertTriangle, CheckCircle2, CircleX } from "lucide-react";
import { DropzoneInput } from "@/components/desk/DropzoneInput";
import { Button } from "@/components/ui/button";
import { importItemMaster, type ImportState } from "./actions";

export function ImportForm() {
  const [state, run, pending] = useActionState<ImportState, FormData>(importItemMaster, null);

  return (
    <form
      action={run}
      className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
    >
      <div className="space-y-4 p-5 sm:p-6">
        <DropzoneInput
          id="file"
          name="file"
          label="Item master (CSV)"
          accept=".csv,text/csv"
          hint="Needs columns for item code, item name, brand and MRP. Pack size and unit are read from the name if the columns are missing. Importing again updates items with the same code."
          required
          disabled={pending}
        />

        {state?.message && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-2.5 font-sans text-sm text-violation"
          >
            <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>{state.message}</span>
          </div>
        )}

        {state?.imported !== undefined && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-control border border-ok/25 bg-ok-tint px-3.5 py-2.5 font-sans text-sm text-ok"
          >
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="tabular">
              Imported {state.imported.toLocaleString("en-IN")} {state.imported === 1 ? "item" : "items"}.
            </span>
          </div>
        )}

        {state?.errors && state.errors.length > 0 && (
          <div
            role="alert"
            className="space-y-2 rounded-control border border-check/25 bg-check-tint px-4 py-3 font-sans text-sm text-check"
          >
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle aria-hidden className="size-4 shrink-0" />
              <span>
                {state.errors.length.toLocaleString("en-IN")} {state.errors.length === 1 ? "row was" : "rows were"}{" "}
                skipped
              </span>
            </p>
            <ul className="list-disc space-y-1 pl-5 text-ink">
              {state.errors.slice(0, 10).map((e) => (
                <li key={e.row}>
                  Row {e.row}: {e.message}
                </li>
              ))}
            </ul>
            {state.errors.length > 10 && (
              <p className="text-ink-muted">
                And {(state.errors.length - 10).toLocaleString("en-IN")} more.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-line bg-surface-subtle/40 px-5 py-4 sm:px-6">
        <Button type="submit" disabled={pending}>
          {pending ? "Importing items" : "Import items"}
        </Button>
      </div>
    </form>
  );
}
