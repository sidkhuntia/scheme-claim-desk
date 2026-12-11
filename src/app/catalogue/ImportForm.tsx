"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass, labelClass } from "@/components/field-styles";
import { importItemMaster, type ImportState } from "./actions";

export function ImportForm() {
  const [state, run, pending] = useActionState<ImportState, FormData>(importItemMaster, null);
  return (
    <form action={run} className="space-y-4 rounded-sheet border border-line bg-sheet p-4 sm:p-6">
      <div className="space-y-2">
        <label htmlFor="file" className={`${labelClass} block`}>
          Item master (CSV)
        </label>
        <input id="file" name="file" type="file" accept=".csv,text/csv" required className={controlClass} />
        <p className="font-sans text-sm text-ink-muted">
          Needs columns for item code, item name, brand and MRP. Pack size and unit are read from the name if the
          columns are missing. Importing again updates items with the same code.
        </p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Importing" : "Import items"}
      </Button>
      {state?.message && (
        <p role="alert" className="font-sans text-violation">
          {state.message}
        </p>
      )}
      {state?.imported !== undefined && (
        <p role="status" className="font-sans text-ok">
          Imported {state.imported} items.
        </p>
      )}
      {state?.errors && state.errors.length > 0 && (
        <div className="font-sans text-sm">
          <p className="font-semibold text-ink">{state.errors.length} rows were skipped:</p>
          <ul className="mt-1 list-disc pl-5 text-ink-muted">
            {state.errors.slice(0, 10).map((e) => (
              <li key={e.row}>
                Row {e.row}: {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
