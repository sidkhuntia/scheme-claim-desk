import { controlClass, hintClass, textareaClass } from "@/components/field-styles";
import type { FieldKey } from "@/intake/fields";
import { toInputText } from "@/intake/input";

const HINTS: Partial<Record<FieldKey, string>> = {
  coveredSkus: "One product per line, in the circular's words.",
  excludedSkus: "One product or pack size per line.",
  slabs: "One slab per line: the monthly value in rupees, then the percent. For example: 50000 2",
  validFrom: "Date as YYYY-MM-DD.",
  validTo: "Date as YYYY-MM-DD.",
  claimDeadline: "Date as YYYY-MM-DD.",
};

export function FieldControl({ fieldKey, value, id }: { fieldKey: FieldKey; value?: unknown; id: string }) {
  const current = value === undefined ? "" : toInputText(fieldKey, value);
  const hint = HINTS[fieldKey];

  return (
    <div className="space-y-1.5">
      {fieldKey === "coveredSkus" || fieldKey === "excludedSkus" || fieldKey === "slabs" ? (
        <textarea id={id} name="raw" rows={4} required defaultValue={current} className={textareaClass} />
      ) : fieldKey === "combinable" ? (
        <select id={id} name="raw" required defaultValue={current} className={controlClass}>
          <option value="" disabled>
            Choose
          </option>
          <option value="yes">Yes, it can be combined</option>
          <option value="no">No, it cannot be combined</option>
        </select>
      ) : fieldKey === "valueBasis" ? (
        <select id={id} name="raw" required defaultValue={current} className={controlClass}>
          <option value="" disabled>
            Choose
          </option>
          <option value="pre_gst">Before GST</option>
          <option value="post_gst">Including GST</option>
        </select>
      ) : fieldKey === "validFrom" || fieldKey === "validTo" || fieldKey === "claimDeadline" ? (
        <input
          id={id}
          name="raw"
          type="date"
          required
          defaultValue={current}
          className={`${controlClass} tabular`}
        />
      ) : fieldKey === "percent" || fieldKey === "buyQty" || fieldKey === "freeQty" ? (
        <input
          id={id}
          name="raw"
          type="number"
          step="any"
          min="0"
          required
          defaultValue={current}
          className={`${controlClass} tabular`}
        />
      ) : (
        <input id={id} name="raw" type="text" required defaultValue={current} className={controlClass} />
      )}
      {hint && <p className={hintClass}>{hint}</p>}
    </div>
  );
}
