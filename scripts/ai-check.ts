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

type Expected = { id: string; file: string; schemes: { rule: Record<string, { value?: unknown } | string> | null }[] };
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
      continue;
    }
    const wrong = FIELDS.filter((f) => res.data[f] !== (v.cols.findIndex(([c]) => c === f) === -1 ? null : v.cols.findIndex(([c]) => c === f)));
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
      continue;
    }
    const { draft, usage } = res.data;
    tokens = { in: tokens.in + usage.inputTokens, out: tokens.out + usage.outputTokens };
    const status: Record<string, number> = {};
    for (const f of Object.values(draft.fields)) if (f) status[f.status] = (status[f.status] ?? 0) + 1;
    const matches = PLAIN.flatMap((k) => {
      const want = c.schemes.map((s) => (s.rule?.[k] as { value?: unknown } | undefined)?.value).filter((v) => v !== undefined);
      if (!want.length) return [];
      const got = draft.fields[k]?.value;
      return [`${k}:${want.some((w) => w === got) ? "ok" : `WRONG(${JSON.stringify(got)})`}`];
    });
    console.log(`${c.id.padEnd(15)} type=${draft.type} ${JSON.stringify(status)} ${usage.inputTokens}in/${usage.outputTokens}out ${secs}s`);
    console.log(`${"".padEnd(15)} ${matches.join(" ")}`);
  }
  console.log(`tokens: ${tokens.in} in, ${tokens.out} out`);
  await mappingCheck();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
