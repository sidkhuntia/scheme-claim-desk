import Link from "next/link";
import { AlertTriangle, CircleX, Info } from "lucide-react";
import { controlClass, labelClass } from "@/components/field-styles";
import { FIELDS, FIELD_LABELS, REQUIRED } from "@/imports/columns";
import type { Summary } from "@/imports/summary";
import { formatDate, formatInr } from "@/lib/format";

const SOURCE = {
  saved: "You confirmed this layout before, so its columns are filled in.",
  suggested: "The columns were matched by their names. Check them against the preview.",
  chosen: "These are the columns you chose.",
} as const;

// The columns the file has, one choice per field the program needs. Posted with the form, so the
// person's choice is what the next check and the import use.
export function ColumnFields({ summary }: { summary: Summary }) {
  return (
    <fieldset className="space-y-4">
      <div className="space-y-1">
        <legend className="font-sans text-base font-semibold text-ink">Columns</legend>
        <p className="font-sans text-sm text-ink-muted">{SOURCE[summary.mappingSource]}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f} className="space-y-1.5">
            <label htmlFor={`col_${f}`} className={`${labelClass} block`}>
              {FIELD_LABELS[f]}
              {REQUIRED.includes(f) ? "" : <span className="font-normal text-ink-muted"> (optional)</span>}
            </label>
            <select
              id={`col_${f}`}
              name={`col_${f}`}
              defaultValue={summary.mapping[f] === null ? "" : String(summary.mapping[f])}
              className={controlClass}
            >
              <option value="">{REQUIRED.includes(f) ? "Choose a column" : "Not in this file"}</option>
              {summary.header.map((h, i) => (
                <option key={i} value={i}>
                  {h || `Column ${i + 1}`}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {summary.mappingProblem && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-2.5 font-sans text-sm text-violation"
        >
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{summary.mappingProblem}</span>
        </div>
      )}
    </fieldset>
  );
}

export function FileProblems({ summary }: { summary: Summary }) {
  return (
    <div className="space-y-3.5 font-sans text-sm">
      {summary.issues.total > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded-control border border-violation/25 bg-violation-tint px-4 py-3 text-violation"
        >
          <p className="flex items-center gap-2 font-semibold">
            <CircleX aria-hidden className="size-4 shrink-0" />
            <span>
              {summary.issues.total.toLocaleString("en-IN")}{" "}
              {summary.issues.total === 1 ? "row cannot" : "rows cannot"} be read
            </span>
          </p>
          <ul className="list-disc space-y-1 pl-5 text-ink">
            {summary.issues.shown.map((i) => (
              <li key={i.row}>{i.message}</li>
            ))}
          </ul>
          {summary.issues.total > summary.issues.shown.length && (
            <p className="text-ink-muted">
              And {(summary.issues.total - summary.issues.shown.length).toLocaleString("en-IN")} more.
            </p>
          )}
        </div>
      )}

      {summary.unmatched.total > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded-control border border-violation/25 bg-violation-tint px-4 py-3 text-violation"
        >
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle aria-hidden className="size-4 shrink-0" />
            <span>
              {summary.unmatched.total.toLocaleString("en-IN")} stock{" "}
              {summary.unmatched.total === 1 ? "item is" : "items are"} not matched to your catalogue
            </span>
          </p>
          <ul className="list-disc space-y-1 pl-5 text-ink">
            {summary.unmatched.shown.map((u) => (
              <li key={u.name}>
                <span className="font-medium">{u.name}</span>{" "}
                <span className="text-ink-muted">
                  ({u.lines.toLocaleString("en-IN")} {u.lines === 1 ? "line" : "lines"})
                  {u.why === "several"
                    ? " — matches more than one catalogue item"
                    : " — no catalogue item has this name and pack size"}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-ink-muted">
            Add these to your item master on the{" "}
            <Link href="/catalogue" className="font-semibold text-stamp underline underline-offset-4">
              Catalogue
            </Link>{" "}
            page, then check again.
          </p>
        </div>
      )}

      {summary.warningCount > 0 && (
        <div className="flex items-start gap-2.5 rounded-control border border-check/25 bg-check-tint px-4 py-3 text-check">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            {summary.warningCount.toLocaleString("en-IN")}{" "}
            {summary.warningCount === 1 ? "row has" : "rows have"} a gross amount that is not quantity times rate.
            They are used as quantity times rate.
          </span>
        </div>
      )}

      {summary.skippedVouchers > 0 && (
        <div className="flex items-start gap-2.5 rounded-control border border-line bg-surface-subtle/60 px-4 py-3 text-ink-muted">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          <span>
            {summary.skippedVouchers.toLocaleString("en-IN")} credit notes, returns or other non-sales vouchers were
            left out.
          </span>
        </div>
      )}
    </div>
  );
}

export function FilePreview({ summary }: { summary: Summary }) {
  if (summary.lineCount === 0) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-sans text-base font-semibold text-ink">Preview</h3>
        <p className="tabular font-sans text-sm text-ink-muted">
          {summary.lineCount.toLocaleString("en-IN")} lines in {summary.voucherCount.toLocaleString("en-IN")}{" "}
          {summary.voucherCount === 1 ? "invoice" : "invoices"}
          {summary.from && summary.to && ` · ${formatDate(summary.from)} to ${formatDate(summary.to)}`}
        </p>
      </div>
      <div className="overflow-x-auto rounded-control border border-line">
        <table className="w-full min-w-[36rem] font-sans text-sm">
          <thead>
            <tr className="border-b border-line bg-surface-subtle text-left text-ink-muted">
              <th scope="col" className="py-2.5 pr-3 pl-3.5 font-semibold">
                Invoice
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Retailer
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Item
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Qty
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Rate
              </th>
              <th scope="col" className="py-2.5 pr-3.5 pl-3 text-right font-semibold">
                Discount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-sheet">
            {summary.preview.map((p, i) => (
              <tr key={`${p.voucherNo}-${i}`}>
                <td className="py-2.5 pr-3 pl-3.5 whitespace-nowrap">
                  <span className="font-semibold text-ink">{p.voucherNo}</span>
                  <span className="tabular ml-1.5 text-ink-muted">{formatDate(p.date)}</span>
                </td>
                <td className="px-3 py-2.5 text-ink">{p.retailer}</td>
                <td className="px-3 py-2.5 text-ink">{p.item}</td>
                <td className="tabular px-3 py-2.5 text-right text-ink">{p.quantity.toLocaleString("en-IN")}</td>
                <td className="tabular px-3 py-2.5 text-right text-ink">{formatInr(p.ratePaise, true)}</td>
                <td className="tabular py-2.5 pr-3.5 pl-3 text-right font-semibold text-ink">
                  {formatInr(p.discountPaise, true)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
