import { FIELDS, type ColumnMapping } from "./columns";

const MAX_BYTES = 10 * 1024 * 1024;

// The column choices posted by the mapping selects, or undefined when the form has none yet.
export function chosenMapping(formData: FormData): ColumnMapping | undefined {
  if (!formData.has("col_date")) return undefined;
  return Object.fromEntries(
    FIELDS.map((f) => {
      const v = formData.get(`col_${f}`);
      return [f, typeof v === "string" && v !== "" ? Number(v) : null];
    }),
  ) as ColumnMapping;
}

// The uploaded file, or pasted rows, or the reason there is neither.
export async function readRegisterFile(formData: FormData): Promise<{ bytes: Uint8Array; fileName: string } | string> {
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) return "That file is larger than 10 MB. Import it in parts.";
    return { bytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name };
  }
  const pasted = formData.get("paste");
  if (typeof pasted === "string" && pasted.trim()) return { bytes: new TextEncoder().encode(pasted), fileName: "pasted.csv" };
  return "Choose a sales register file.";
}
