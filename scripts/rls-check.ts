// Proves tenant isolation against the local stack: `aws amplifygen3 local run`, then `pnpm rls-check`.
// Creates three throwaway users and two tenants, runs every check through the Data API (never
// SQL, which bypasses RLS), then deletes the users and tenants. Refuses any backend that is not
// on localhost.
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const url: string = process.env.AMPLIFY_BACKEND_URL ?? local.endpoint;
const key: string = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "hpk_v1.local";
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
  console.error(`refusing to run against ${url}: rls-check is for the local stack only`);
  process.exit(2);
}
// The local stack signs service_role requests with any credentials; never use real ones here.
process.env.AMPLIFY_BACKEND_URL = url;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = key;
process.env.AWS_ACCESS_KEY_ID = "local";
process.env.AWS_SECRET_ACCESS_KEY = "local";
process.env.AWS_REGION = "us-east-1";
delete process.env.AWS_PROFILE;
delete process.env.AWS_SESSION_TOKEN;

type Res = { data: unknown; error: unknown };
let failures = 0;

function report(ok: boolean, label: string) {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
}

const rowCount = (r: Res) => (Array.isArray(r.data) ? r.data.length : r.data ? 1 : 0);
const succeeded = (label: string, r: Res) => report(!r.error && rowCount(r) > 0, label);
const refused = (label: string, r: Res) => report(Boolean(r.error) || rowCount(r) === 0, label);
const refusedWithError = (label: string, r: Res) => report(Boolean(r.error), label);

async function signUp(tag: string, password: string) {
  const client = createClient(url, key);
  const email = `rls-check-${tag}-${Date.now()}@example.com`;
  const up = await client.auth.signUp.email({ email, password, name: `rls ${tag}` });
  if (up.error) throw new Error(`sign-up ${tag}: ${up.error.code}`);
  const inn = await client.auth.signIn.email({ email, password });
  if (inn.error || !inn.data?.user) throw new Error(`sign-in ${tag}: ${inn.error?.code}`);
  return { client, id: inn.data.user.id, email };
}

const id = () => randomUUID();

async function main() {
  const { adminClient } = await import("../src/lib/admin");
  const { consumeAiRun } = await import("../src/lib/ai/quota");

  const password = randomBytes(18).toString("base64");
  const a = await signUp("a", password);
  const b = await signUp("b", password);
  const outsider = await signUp("o", password);
  const admin = adminClient();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const scopes = [a, b, outsider].map((user) => `user:${user.id}`);
  const authAdmin = createServerAdmin({ baseUrl: `${url}/auth` });
  const tenantA = id();
  const tenantB = id();

  try {
    console.log(`users: ${a.email}, ${b.email}, ${outsider.email}\n`);

    // tenants and memberships are written by the server only
    succeeded(
      "service role creates two tenants",
      await admin.from("tenant").insert([
        { id: tenantA, name: "rls A" },
        { id: tenantB, name: "rls B" },
      ]).select("id"),
    );
    succeeded(
      "service role adds A to tenant A and B to tenant B",
      await admin.from("membership").insert([
        { tenant_id: tenantA, user_id: a.id, role: "owner" },
        { tenant_id: tenantB, user_id: b.id, role: "owner" },
      ]).select("user_id"),
    );
    refusedWithError("A cannot create a tenant", await a.client.from("tenant").insert({ name: "mine" }).select("id"));
    refusedWithError(
      "A cannot add self to tenant B",
      await a.client.from("membership").insert({ tenant_id: tenantB, user_id: a.id }).select("user_id"),
    );
    refusedWithError(
      "outsider cannot add self to tenant A",
      await outsider.client.from("membership").insert({ tenant_id: tenantA, user_id: outsider.id }).select("user_id"),
    );
    refused("A cannot rename own tenant", await a.client.from("tenant").update({ name: "x" }).eq("id", tenantA).select("id"));
    refused("A cannot remove own membership", await a.client.from("membership").delete().eq("tenant_id", tenantA).select("user_id"));
    report(rowCount(await a.client.from("tenant").select("id")) === 1, "A sees only own tenant");
    report(rowCount(await a.client.from("membership").select("user_id")) === 1, "A sees only own membership");
    report(rowCount(await outsider.client.from("tenant").select("id")) === 0, "outsider sees no tenant");

    // a full set of rows in tenant A, written by A through the Data API
    const ids = {
      brand: id(),
      sku: id(),
      retailer: id(),
      circular: id(),
      scheme: id(),
      rule: id(),
      mapping: id(),
      columnMapping: id(),
      batch: id(),
      invoice: id(),
      line: id(),
      run: id(),
      result: id(),
      claim: id(),
      claimLine: id(),
    };
    const t = { tenant_id: tenantA };
    const inserts: [string, string, Record<string, unknown>][] = [
      ["brand", ids.brand, { ...t, id: ids.brand, name: "Sunrise" }],
      ["sku", ids.sku, { ...t, id: ids.sku, brand_id: ids.brand, code: "S1", name: "Glucose 100 g", pack_size: 100, unit: "g", mrp_paise: 1000 }],
      ["retailer", ids.retailer, { ...t, id: ids.retailer, name: "Sharma Stores" }],
      ["circular", ids.circular, { ...t, id: ids.circular, brand_id: ids.brand, file_name: "c.pdf", content_type: "application/pdf" }],
      ["scheme", ids.scheme, { ...t, id: ids.scheme, brand_id: ids.brand, scheme_code: "SUN-DEC" }],
      ["scheme_rule_version", ids.rule, { ...t, id: ids.rule, scheme_id: ids.scheme, circular_id: ids.circular, version: 1, scheme_type: "flat_percent", rule: { type: "flat_percent" } }],
      ["sku_mapping", ids.mapping, { ...t, id: ids.mapping, brand_id: ids.brand, circular_text: "glucose 100 g", sku_id: ids.sku, source: "user" }],
      ["column_mapping", ids.columnMapping, { ...t, id: ids.columnMapping, layout_signature: "abc", mapping: {} }],
      ["import_batch", ids.batch, { ...t, id: ids.batch, file_name: "r.csv", column_mapping_id: ids.columnMapping, line_count: 1 }],
      ["invoice", ids.invoice, { ...t, id: ids.invoice, voucher_no: "INV-1", invoice_date: "2026-12-01", retailer_id: ids.retailer, import_batch_id: ids.batch }],
      ["invoice_line", ids.line, { ...t, id: ids.line, invoice_id: ids.invoice, line_no: 1, sku_id: ids.sku, brand_id: ids.brand, quantity: 10, rate_paise: 1000, gross_paise: 10000 }],
      ["evaluation_run", ids.run, { ...t, id: ids.run, line_count: 1 }],
      ["line_result", ids.result, { ...t, id: ids.result, run_id: ids.run, invoice_line_id: ids.line, rule_version_id: ids.rule, status: "qualifies", reason: "matches_rule", expected_paise: 500, given_paise: 500, variance_paise: 0, claimable_paise: 500 }],
      ["claim", ids.claim, { ...t, id: ids.claim, rule_version_id: ids.rule, period: "2026-12", total_paise: 500 }],
      ["claim_line", ids.claimLine, { ...t, id: ids.claimLine, claim_id: ids.claim, invoice_line_id: ids.line, amount_paise: 500 }],
    ];

    for (const [table, rowId, row] of inserts) {
      succeeded(`A inserts into ${table}`, await a.client.from(table).insert(row).select("id"));
      succeeded(`A reads own ${table}`, await a.client.from(table).select("id").eq("id", rowId));
      refused(`B cannot read A's ${table}`, await b.client.from(table).select("id").eq("id", rowId));
      refused(`outsider cannot read A's ${table}`, await outsider.client.from(table).select("id").eq("id", rowId));
      refusedWithError(
        `B cannot insert into ${table} for tenant A`,
        await b.client.from(table).insert({ ...row, id: id() }).select("id"),
      );
    }

    // updates and deletes by another tenant touch nothing
    const setNote: Record<string, Record<string, unknown>> = {
      brand: { name: "hijacked" },
      sku: { name: "hijacked" },
      retailer: { name: "hijacked" },
      circular: { file_name: "hijacked" },
      scheme: { scheme_code: "HIJACK" },
      scheme_rule_version: { rule: { hijacked: true } },
      sku_mapping: { circular_text: "hijacked" },
      column_mapping: { layout_signature: "hijacked" },
      import_batch: { file_name: "hijacked" },
      invoice: { voucher_no: "HIJACK" },
      invoice_line: { quantity: 999 },
      evaluation_run: { line_count: 999 },
      line_result: { reason: "hijacked" },
      claim: { total_paise: 999 },
      claim_line: { amount_paise: 999 },
    };
    for (const [table, rowId] of inserts) {
      refused(`B cannot update A's ${table}`, await b.client.from(table).update(setNote[table]).eq("id", rowId).select("id"));
      refused(`B cannot delete A's ${table}`, await b.client.from(table).delete().eq("id", rowId).select("id"));
    }
    report(
      rowCount(await admin.from("brand").select("name").eq("id", ids.brand).eq("name", "Sunrise")) === 1,
      "A's brand is unchanged after B's attempts",
    );

    // tenant B cannot hang its rows off tenant A's parents: the composite foreign keys refuse it
    const tb = { tenant_id: tenantB };
    refusedWithError(
      "B cannot add a SKU under A's brand",
      await b.client.from("sku").insert({ ...tb, brand_id: ids.brand, code: "X", name: "x", pack_size: 1, unit: "g", mrp_paise: 1 }).select("id"),
    );
    refusedWithError(
      "B cannot add an invoice for A's retailer",
      await b.client.from("invoice").insert({ ...tb, voucher_no: "X", invoice_date: "2026-12-01", retailer_id: ids.retailer }).select("id"),
    );
    refusedWithError(
      "B cannot claim A's invoice line",
      await b.client.from("claim_line").insert({ ...tb, claim_id: ids.claim, invoice_line_id: ids.line, amount_paise: 1 }).select("id"),
    );
    const bBrand = id();
    succeeded("B inserts own brand", await b.client.from("brand").insert({ ...tb, id: bBrand, name: "Kiran" }).select("id"));
    refusedWithError(
      "B cannot map A's SKU to B's brand",
      await b.client.from("sku_mapping").insert({ ...tb, brand_id: bBrand, circular_text: "x", sku_id: ids.sku, source: "user" }).select("id"),
    );

    // integrity: a voucher number is unique per tenant, a line is claimed once
    refusedWithError(
      "the same voucher number cannot be imported twice",
      await a.client.from("invoice").insert({ ...t, voucher_no: "INV-1", invoice_date: "2026-12-01", retailer_id: ids.retailer }).select("id"),
    );
    refusedWithError(
      "an invoice line cannot be in two claims",
      await a.client.from("claim_line").insert({ ...t, claim_id: ids.claim, invoice_line_id: ids.line, amount_paise: 1 }).select("id"),
    );
    refusedWithError(
      "a claim period must look like YYYY-MM",
      await a.client.from("claim").insert({ ...t, rule_version_id: ids.rule, period: "Dec-2026" }).select("id"),
    );
    refusedWithError(
      "a confirmed rule needs its rule, confirmer and time",
      await a.client.from("scheme_rule_version").insert({ ...t, scheme_id: ids.scheme, version: 2, scheme_type: "flat_percent", status: "confirmed" }).select("id"),
    );

    // a confirmed rule version is frozen
    succeeded(
      "A edits a draft rule version",
      await a.client.from("scheme_rule_version").update({ rule: { type: "flat_percent", edited: true } }).eq("id", ids.rule).select("id"),
    );
    succeeded(
      "A confirms the rule version",
      await a.client
        .from("scheme_rule_version")
        .update({ status: "confirmed", confirmed_at: new Date().toISOString(), confirmed_by: a.id })
        .eq("id", ids.rule)
        .select("id"),
    );
    refused("A cannot edit a confirmed rule version", await a.client.from("scheme_rule_version").update({ rule: { edited: "again" } }).eq("id", ids.rule).select("id"));
    refused("A cannot delete a confirmed rule version", await a.client.from("scheme_rule_version").delete().eq("id", ids.rule).select("id"));
    refusedWithError(
      "even the service role cannot edit a confirmed rule version",
      await admin.from("scheme_rule_version").update({ rule: { edited: "by server" } }).eq("id", ids.rule).select("id"),
    );
    succeeded(
      "A adds version 2 of the same scheme",
      await a.client.from("scheme_rule_version").insert({ ...t, scheme_id: ids.scheme, version: 2, scheme_type: "flat_percent", rule: { type: "flat_percent" } }).select("id"),
    );
    refusedWithError(
      "two rows cannot share a scheme version",
      await a.client.from("scheme_rule_version").insert({ ...t, scheme_id: ids.scheme, version: 2, scheme_type: "flat_percent" }).select("id"),
    );

    // AI log and quota: read-only for members, writable by the server
    succeeded(
      "service role logs an AI call",
      await admin.from("ai_call").insert({ tenant_id: tenantA, user_id: a.id, task: "circular_extraction", model_id: "test", input_tokens: 10, output_tokens: 5, outcome: "ok" }).select("id"),
    );
    succeeded("A reads the AI log of own tenant", await a.client.from("ai_call").select("id").eq("tenant_id", tenantA));
    refused("B cannot read A's AI log", await b.client.from("ai_call").select("id").eq("tenant_id", tenantA));
    refusedWithError(
      "A cannot write the AI log",
      await a.client.from("ai_call").insert({ tenant_id: tenantA, user_id: a.id, task: "sku_mapping", model_id: "x", outcome: "ok" }).select("id"),
    );
    refusedWithError("A cannot read the quota table", await a.client.from("ai_quota").select("scope"));
    refusedWithError("A cannot write the quota table", await a.client.from("ai_quota").insert({ scope: `user:${a.id}`, day: "2026-12-01", runs: -1 }).select("scope"));
    refusedWithError(
      "A cannot call consume_ai_run",
      await a.client.rpc("consume_ai_run", { p_user: a.id, p_user_limit: 1000, p_global_limit: 1000 }),
    );

    const initial = await admin.from("ai_quota").select("runs").eq("scope", "global").eq("day", day);
    if (initial.error) throw new Error(initial.error.message);
    const baseline = (initial.data as { runs: number }[])[0]?.runs ?? 0;
    process.env.AI_USER_DAILY_LIMIT = "10";
    process.env.AI_GLOBAL_DAILY_LIMIT = String(baseline + 1000);
    const first = [];
    for (let i = 0; i < 11; i++) first.push(await consumeAiRun(a.id));
    report(first.slice(0, 10).every((r) => r.ok), "runs 1 to 10 for A are allowed");
    const eleventh = first[10];
    report(!eleventh.ok && eleventh.reason === "user_limit", "run 11 for A is refused as user_limit");
    const burst = await Promise.all(Array.from({ length: 15 }, () => consumeAiRun(b.id)));
    report(burst.filter((r) => r.ok).length === 10, "15 parallel runs for B: exactly 10 allowed");

    process.env.AI_USER_DAILY_LIMIT = "1000";
    process.env.AI_GLOBAL_DAILY_LIMIT = String(baseline + 25);
    const globalBurst = await Promise.all(Array.from({ length: 12 }, () => consumeAiRun(outsider.id)));
    const allowed = globalBurst.filter((r) => r.ok).length;
    report(
      allowed === 5 && globalBurst.filter((r) => !r.ok && r.reason === "global_limit").length === 7,
      `with 5 runs remaining globally, 12 parallel runs allow exactly 5 (got ${allowed})`,
    );
    const quota = await admin.from("ai_quota").select("scope, runs").eq("day", day);
    const rowsOf = (quota.data ?? []) as { scope: string; runs: number }[];
    report(rowsOf.find((r) => r.scope === "global")?.runs === baseline + 25, "the global counter stopped at the cap");
    report(rowsOf.find((r) => r.scope === `user:${outsider.id}`)?.runs === 5, "a refused run is not counted against the user");

    // removing a tenant removes everything under it, confirmed rules included
    succeeded("service role deletes tenant A", await admin.from("tenant").delete().eq("id", tenantA).select("id"));
    const left = await Promise.all(
      [...inserts.map(([table]) => table), "ai_call"].map((table) => admin.from(table).select("id").eq("tenant_id", tenantA)),
    );
    report(left.every((r) => rowCount(r) === 0), "every table is empty for tenant A after it is deleted");
  } finally {
    await admin.from("tenant").delete().in("id", [tenantA, tenantB]);
    // Subtract only these test accounts' usage. Compare before updating so a
    // concurrent caller's increment is never overwritten.
    const usage = await admin.from("ai_quota").select("runs").in("scope", scopes).eq("day", day);
    const consumed = ((usage.data ?? []) as { runs: number }[]).reduce((n, r) => n + r.runs, 0);
    if (consumed) {
      const global = await admin.from("ai_quota").select("runs").eq("scope", "global").eq("day", day);
      const before = (global.data as { runs: number }[] | null)?.[0]?.runs;
      if (before !== undefined && before >= consumed) {
        const updated = await admin.from("ai_quota").update({ runs: before - consumed })
          .eq("scope", "global").eq("day", day).eq("runs", before).select("scope");
        report(rowCount(updated) === 1, "only test usage removed from the daily counter");
      }
    }
    await admin.from("ai_quota").delete().in("scope", scopes);
    for (const user of [a, b, outsider]) {
      const { error } = await authAdmin.deleteUser({ userId: user.id });
      if (error) {
        failures++;
        console.log(`FAIL  cleanup: could not delete ${user.email} (${error.code})`);
      }
    }
    console.log("\ndeleted the test users and tenants");
  }

  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("rls-check aborted:", e instanceof Error ? e.message : e);
  process.exit(2);
});
