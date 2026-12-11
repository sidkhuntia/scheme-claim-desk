import { FIELDS, FIELD_LABELS, REQUIRED } from "@/imports/columns";
import type { Summary } from "@/imports/summary";
import { controlClass } from "@/components/field-styles";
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
    <fieldset className="space-y-3">
      <legend className="font-sans text-lg font-bold">Columns</legend>
      <p className="font-sans text-sm text-ink-muted">{SOURCE[summary.mappingSource]}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f} className="space-y-1">
            <label htmlFor={`col_${f}`} className="font-sans text-sm font-semibold">
              {FIELD_LABELS[f]}
              {REQUIRED.includes(f) ? "" : " (optional)"}
            </label>
            <select id={`col_${f}`} name={`col_${f}`} defaultValue={summary.mapping[f] === null ? "" : String(summary.mapping[f])} className={controlClass}>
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
        <p role="alert" className="font-sans text-violation">
          {summary.mappingProblem}
        </p>
      )}
    </fieldset>
  );
}

export function FileProblems({ summary }: { summary: Summary }) {
  return (
    <>
      {summary.issues.total > 0 && (
        <div className="font-sans text-sm">
          <p className="font-semibold text-violation">
            {summary.issues.total} {summary.issues.total === 1 ? "row cannot" : "rows cannot"} be read:
          </p>
          <ul className="mt-1 list-disc pl-5 text-ink-muted">
            {summary.issues.shown.map((i) => (
              <li key={i.row}>{i.message}</li>
            ))}
          </ul>
          {summary.issues.total > summary.issues.shown.length && <p className="mt-1 text-ink-muted">and {summary.issues.total - summary.issues.shown.length} more.</p>}
        </div>
      )}
      {summary.unmatched.total > 0 && (
        <div className="font-sans text-sm">
          <p className="font-semibold text-violation">
            {summary.unmatched.total} stock {summary.unmatched.total === 1 ? "item is" : "items are"} not matched to your catalogue:
          </p>
          <ul className="mt-1 list-disc pl-5 text-ink-muted">
            {summary.unmatched.shown.map((u) => (
              <li key={u.name}>
                {u.name} ({u.lines} {u.lines === 1 ? "line" : "lines"}){u.why === "several" ? ", matches more than one catalogue item" : ", no catalogue item has this name and pack size"}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-ink-muted">Add these to your item master on the Catalogue page, then check again.</p>
        </div>
      )}
      {summary.warningCount > 0 && (
        <p className="font-sans text-sm text-ink-muted">
          {summary.warningCount} {summary.warningCount === 1 ? "row has" : "rows have"} a gross amount that is not quantity times rate. They are used as quantity times rate.
        </p>
      )}
      {summary.skippedVouchers > 0 && (
        <p className="font-sans text-sm text-ink-muted">
          {summary.skippedVouchers} credit notes, returns or other non-sales vouchers were left out.
        </p>
      )}
    </>
  );
}

export function FilePreview({ summary }: { summary: Summary }) {
  if (summary.lineCount === 0) return null;
  return (
    <div className="space-y-2">
      <p className="font-sans">
        {summary.lineCount.toLocaleString("en-IN")} lines in {summary.voucherCount.toLocaleString("en-IN")} invoices
        {summary.from && summary.to && `, ${formatDate(summary.from)} to ${formatDate(summary.to)}`}.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] font-sans text-sm">
          <thead>
            <tr className="border-b border-line text-left text-ink-muted">
              <th className="py-1 pr-3 font-medium">Invoice</th>
              <th className="py-1 pr-3 font-medium">Retailer</th>
              <th className="py-1 pr-3 font-medium">Item</th>
              <th className="py-1 pr-3 text-right font-medium">Qty</th>
              <th className="py-1 pr-3 text-right font-medium">Rate</th>
              <th className="py-1 text-right font-medium">Discount</th>
            </tr>
          </thead>
          <tbody>
            {summary.preview.map((p, i) => (
              <tr key={i} className="border-b border-line">
                <td className="py-1 pr-3">
                  {p.voucherNo} <span className="text-ink-muted">{formatDate(p.date)}</span>
                </td>
                <td className="py-1 pr-3">{p.retailer}</td>
                <td className="py-1 pr-3">{p.item}</td>
                <td className="tabular py-1 pr-3 text-right">{p.quantity}</td>
                <td className="tabular py-1 pr-3 text-right">{formatInr(p.ratePaise)}</td>
                <td className="tabular py-1 text-right">{formatInr(p.discountPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
