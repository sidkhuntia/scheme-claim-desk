// Reads every sample circular with the configured OpenRouter model and prints how much of each
// reading the code could verify, and whether the plain fields match samples/circulars/expected.json.
// Calls the real API (a fraction of a cent per circular): `pnpm ai-check [model-id]`.
import { readFileSync } from "node:fs";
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
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
