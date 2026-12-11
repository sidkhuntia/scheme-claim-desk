import { readFileSync } from "node:fs";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
process.env.AMPLIFY_BACKEND_URL = local.endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
process.env.AWS_ACCESS_KEY_ID = "local";
process.env.AWS_SECRET_ACCESS_KEY = "local";
process.env.AWS_REGION = "us-east-1";
delete process.env.AWS_PROFILE;

// Files the claims the sample distributor made in October and November, with the short payments
// the brands left, on a local distributor that has the history imported and the schemes confirmed.
// Local stack only.
export async function seedSampleClaims(tenantName: string): Promise<number> {
  const { adminClient } = await import("../src/lib/admin");
  const { buildSample } = await import("../src/sample/invoices");
  const { sampleSchemes } = await import("../src/sample/schemes");
  const admin = adminClient();

  const tenant = ((await admin.from("tenant").select("id").eq("name", tenantName).limit(1)).data as { id: string }[])[0];
  if (!tenant) throw new Error(`No distributor is named "${tenantName}".`);

  const schemes = (await admin.from("scheme").select("id, scheme_code").eq("tenant_id", tenant.id)).data as { id: string; scheme_code: string }[];
  const versions = (await admin.from("scheme_rule_version").select("id, scheme_id, version").eq("tenant_id", tenant.id)).data as { id: string; scheme_id: string; version: number }[];
  const versionFor = new Map<string, string>();
  for (const s of sampleSchemes) {
    const scheme = schemes.find((x) => x.scheme_code === s.schemeCode);
    const v = versions.find((x) => x.scheme_id === scheme?.id && x.version === s.version);
    if (v) versionFor.set(s.versionId, v.id);
  }

  const lineId = new Map<string, string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await admin
      .from("invoice_line")
      .select("id, line_no, invoice(voucher_no)")
      .eq("tenant_id", tenant.id)
      .order("id")
      .range(from, from + 999);
    const list = data as { id: string; line_no: number; invoice: { voucher_no: string } | { voucher_no: string }[] }[];
    for (const l of list) lineId.set(`${(Array.isArray(l.invoice) ? l.invoice[0] : l.invoice).voucher_no}#${l.line_no}`, l.id);
    if (list.length < 1000) break;
  }

  let made = 0;
  for (const c of buildSample().claims) {
    const versionId = versionFor.get(c.ruleVersionId);
    if (!versionId) throw new Error(`The scheme for ${c.ruleVersionId} is not confirmed on "${tenantName}".`);
    const [y, m] = c.period.split("-").map(Number);
    const filedAt = new Date(Date.UTC(y, m, 5)).toISOString();
    const claim = await admin
      .from("claim")
      .insert({ tenant_id: tenant.id, rule_version_id: versionId, period: c.period, status: c.status, total_paise: c.totalPaise, settled_paise: c.settledPaise, filed_at: filedAt })
      .select("id");
    const claimId = (claim.data as { id: string }[] | null)?.[0]?.id;
    if (!claimId) throw new Error(`Could not save the ${c.period} claim: ${claim.error?.message}`);
    const rows = c.lines.map((l) => ({ tenant_id: tenant.id, claim_id: claimId, invoice_line_id: lineId.get(l.lineKey), amount_paise: l.amountPaise, clause: l.clause }));
    for (let i = 0; i < rows.length; i += 500) {
      const saved = await admin.from("claim_line").insert(rows.slice(i, i + 500));
      if (saved.error) throw new Error(`Could not save claim lines: ${saved.error.message}`);
    }
    made++;
  }
  return made;
}
