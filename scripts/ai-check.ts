// Reads every sample circular with the configured OpenRouter model and prints how much of each
// reading the code could verify, and whether the plain fields match samples/circulars/expected.json.
// Calls the real API (a fraction of a cent per circular): `pnpm ai-check [model-id]`.
import { readFileSync } from "node:fs";
import { FIELDS, type Field } from "../src/imports/columns";
import { suggestColumnsWithModel } from "../src/imports/suggest";
import { extractCircular } from "../src/intake/extract";
import { resolveModelId } from "../src/lib/ai/models";

if (process.argv[2]) process.env.OPENROUTER_MODEL_ID = process.argv[2];
if (!process.env.OPENROUTER_API_KEY) {
  console.error("OPENROUTER_API_KEY is not set (run through `pnpm ai-check`, which loads .env)");
  process.exit(2);
}

let failures = 0;
type Expected = { id: string; file: string; schemes: { rule: Record<string, { value?: unknown; source?: string } | string> | null }[] };
const expected = JSON.parse(readFileSync("samples/circulars/expected.json", "utf8")).circulars as Expected[];
const PLAIN = ["schemeCode", "validFrom", "validTo", "claimDeadline", "combinable", "valueBasis"] as const;


// The same register with headers the built-in names do not know, in another column order, so the
// model has to work out the mapping. The truth is where each field was put.
const ORIGINAL: Field[] = ["date", "retailer", "voucherType", "voucherNo", "item", "qty", "freeQty", "rate", "gross", "discount", "gst"];
const VARIANTS: { name: string; title: boolean; cols: [Field, string][] }[] = [
  { name: "renamed", title: false, cols: [["date", "Bill Dt"], ["retailer", "Customer"], ["voucherType", "Doc Type"], ["voucherNo", "Bill No"], ["item", "Product"], ["qty", "Pcs"], ["freeQty", "Scheme Pcs"], ["rate", "Price/Unit"], ["gross", "Basic Value"], ["discount", "Trade Disc"], ["gst", "Tax"]] },
  { name: "shuffled+title", title: true, cols: [["voucherNo", "Inv#"], ["date", "Inv Date"], ["item", "SKU Description"], ["retailer", "Outlet"], ["rate", "Rt"], ["qty", "Units Sold"], ["gross", "Taxable"], ["gst", "IGST/CGST+SGST"], ["discount", "Disc"], ["freeQty", "Bonus Units"], ["voucherType", "Vch"]] },
  { name: "abbreviated", title: false, cols: [["date", "Dt"], ["voucherNo", "Vch No"], ["retailer", "Party"], ["item", "Item Desc"], ["qty", "Qty."], ["rate", "Rt"], ["gross", "Amt"], ["discount", "Dis"], ["gst", "GST"]] },
];

async function mappingCheck() {
  const lines = readFileSync("samples/sales-register-oct-nov.csv", "utf8").trim().split("\n").slice(1, 13).map((l) => l.split(","));
  console.log(`\ncolumn mapping with ${resolveModelId("mapping")}`);
  for (const v of VARIANTS) {
    const header = v.cols.map(([, h]) => h);
    const body = lines.map((l) => v.cols.map(([f]) => l[ORIGINAL.indexOf(f)]));
    const rows = [...(v.title ? [["Sales Register", "Sunrise Distributors", "", ""]] : []), header, ...body];
    const started = Date.now();
    const res = await suggestColumnsWithModel(rows, v.title ? 1 : 0);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (!res.ok) {
      console.log(`${v.name.padEnd(15)} FAILED ${res.error.code} (${secs}s)`);
      failures++;
      continue;
    }
    const wrong = FIELDS.filter((f) => res.data[f] !== (v.cols.findIndex(([c]) => c === f) === -1 ? null : v.cols.findIndex(([c]) => c === f)));
    failures += wrong.length;
    console.log(`${v.name.padEnd(15)} ${wrong.length ? `WRONG ${wrong.map((f) => `${f}=${res.data[f]}`).join(" ")}` : "all fields right"} (${secs}s)`);
  }
}

async function main() {
  console.log(`model: ${resolveModelId("circular")}`);
  let tokens = { in: 0, out: 0 };
  for (const c of expected) {
    const file = `samples/circulars/${c.file}`;
    const started = Date.now();
    const res = await extractCircular({
      bytes: new Uint8Array(readFileSync(file)),
      contentType: file.endsWith(".pdf") ? "application/pdf" : "image/jpeg",
    });
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (!res.ok) {
      console.log(`${c.id.padEnd(15)} FAILED ${res.error.code} (${secs}s)`);
      failures++;
      continue;
    }
    const { draft, usage } = res.data;
    tokens = { in: tokens.in + usage.inputTokens, out: tokens.out + usage.outputTokens };
    const status: Record<string, number> = {};
    for (const f of Object.values(draft.fields)) if (f) status[f.status] = (status[f.status] ?? 0) + 1;
    const expectedType = c.schemes[0]?.rule?.type ?? "unsupported";
    if (expectedType !== draft.type) {
      failures++;
      console.error(c.id, "expected type", expectedType, "got", draft.type);
    }
    const matches = PLAIN.flatMap((k) => {
      // The confirmed fixture includes human decisions the source never states.
      const want = c.schemes.flatMap(({ rule }) => {
        const field = rule?.[k];
        if (!field || typeof field === "string") return [];
        if (field.source !== "user") return [field.value];
        if (c.id === "sun-oct-12" && k === "validTo") return ["2026-11-30"];
        // The photo has no explicit deadline or tax basis. Do not reward guessing.
        return [undefined];
      });
      if (!want.length) return [];
      const got = draft.fields[k]?.value;
      const matchesSource = want.includes(got);
      if (!matchesSource) failures++;
      return [`${k}:${matchesSource ? (got === undefined ? "manual" : "ok") : `WRONG(${JSON.stringify(got)})`}`];
    });
    console.log(`${c.id.padEnd(15)} type=${draft.type} ${JSON.stringify(status)} ${usage.inputTokens}in/${usage.outputTokens}out ${secs}s`);
    console.log(`${"".padEnd(15)} ${matches.join(" ")}`);
  }
  console.log(`tokens: ${tokens.in} in, ${tokens.out} out`);
  await mappingCheck();
  if (failures) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
