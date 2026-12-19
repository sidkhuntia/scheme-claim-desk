"use client";

import { useActionState, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleX } from "lucide-react";
import { DropzoneInput } from "@/components/desk/DropzoneInput";
import { Stepper } from "@/components/register/Stepper";
import { submitTo } from "@/components/register/submit";
import { Button } from "@/components/ui/button";
import { importStep } from "@/imports/steps";
import { formatInr } from "@/lib/format";
import { importItemMaster, type ImportState } from "./actions";

const STEPS = ["Upload", "Validate", "Confirm"] as const;

// Check, then import. The check reads the file and shows what an import would do; it writes
// nothing, so cancelling at any point leaves the catalogue exactly as it was.
export function ImportForm() {
  const [state, run, pending] = useActionState<ImportState, FormData>(importItemMaster, null);
  const [cancelled, setCancelled] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const shown = cancelled ? null : state;
  const preview = shown?.preview;
  const hasErrors = (shown?.errors?.length ?? 0) > 0;

  const full = importStep({
    checked: Boolean(preview) || shown?.imported !== undefined,
    mappingProblem: false,
    needsFixing: hasErrors && !preview?.itemCount,
    ready: Boolean(preview),
    imported: shown?.imported !== undefined,
  });
  // The shared logic has four steps. This form has no column matching, so map it onto three.
  const step = { done: full.done, current: Math.max(0, full.current - 1) };

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        setCancelled(false);
        submitTo(run)(e);
      }}
      className="space-y-4"
    >
      <Stepper step={step} steps={STEPS} />

      <div className="panel overflow-hidden">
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

          {shown?.message && (
            <div role="alert" className="flex items-start gap-2.5 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-2.5 font-sans text-sm text-violation">
              <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>{shown.message}</span>
            </div>
          )}

          {shown?.imported !== undefined && (
            <div role="status" className="flex items-start gap-2.5 rounded-control border border-ok/25 bg-ok-tint px-3.5 py-2.5 font-sans text-sm text-ok">
              <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="tabular">
                Imported {shown.imported.toLocaleString("en-IN")} {shown.imported === 1 ? "item" : "items"}.
              </span>
            </div>
          )}

          {preview && (
            <div className="space-y-3 font-sans text-sm">
              <p className="tabular font-semibold text-ink">
                {preview.itemCount.toLocaleString("en-IN")} {preview.itemCount === 1 ? "item" : "items"} in{" "}
                {preview.brandCount.toLocaleString("en-IN")} {preview.brandCount === 1 ? "brand" : "brands"} can be imported
                {preview.brands.length > 0 && (
                  <span className="font-normal text-ink-secondary">
                    : {preview.brands.join(", ")}
                    {preview.brandCount > preview.brands.length ? " and more" : ""}
                  </span>
                )}
              </p>
              <div className="overflow-x-auto rounded-control border border-line">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Item</th>
                      <th scope="col" className="num">
                        MRP
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.sample.map((i) => (
                      <tr key={i.code}>
                        <td className="whitespace-nowrap font-semibold">{i.code}</td>
                        <td>{i.name}</td>
                        <td className="num">{formatInr(i.mrpPaise, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {hasErrors && (
            <div role="alert" className="space-y-2 rounded-control border border-check/25 bg-check-tint px-4 py-3 font-sans text-sm text-check">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle aria-hidden className="size-4 shrink-0" />
                <span>
                  {shown!.errors!.length.toLocaleString("en-IN")} {shown!.errors!.length === 1 ? "row" : "rows"} will be skipped
                </span>
              </p>
              <ul className="list-disc space-y-1 pl-5 text-ink">
                {shown!.errors!.slice(0, 10).map((e) => (
                  <li key={e.row}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
              {shown!.errors!.length > 10 && <p className="text-ink-secondary">And {(shown!.errors!.length - 10).toLocaleString("en-IN")} more.</p>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-line bg-surface-subtle px-5 py-4 sm:px-6">
          <Button type="submit" name="intent" value="check" variant={preview ? "outline" : "default"} disabled={pending}>
            {pending ? "Reading file" : preview ? "Check again" : "Check file"}
          </Button>
          {preview && preview.itemCount > 0 && shown?.imported === undefined && (
            <Button type="submit" name="intent" value="import" disabled={pending}>
              Import {preview.itemCount.toLocaleString("en-IN")} {preview.itemCount === 1 ? "item" : "items"}
            </Button>
          )}
          {(preview || shown?.message) && shown?.imported === undefined && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setCancelled(true);
                form.current?.reset();
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
