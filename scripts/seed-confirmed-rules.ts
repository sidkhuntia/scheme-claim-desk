import { readFileSync } from "node:fs";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
process.env.AMPLIFY_BACKEND_URL = local.endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
process.env.AWS_ACCESS_KEY_ID = "local";
process.env.AWS_SECRET_ACCESS_KEY = "local";
process.env.AWS_REGION = "us-east-1";
delete process.env.AWS_PROFILE;

// Confirms the sample schemes on a local distributor that has imported the item master, as if a
// person had confirmed each rule card. Local stack only.
export async function seedConfirmedRules(tenantName: string): Promise<number> {
  const { adminClient } = await import("../src/lib/admin");
  const { sampleSchemes } = await import("../src/sample/schemes");
  const admin = adminClient();

  const tenant = ((await admin.from("tenant").select("id").eq("name", tenantName).limit(1)).data as { id: string }[])[0];
  if (!tenant) throw new Error(`No distributor is named "${tenantName}".`);
  const owner = ((await admin.from("membership").select("user_id").eq("tenant_id", tenant.id).limit(1)).data as { user_id: string }[])[0];
  const brands = (await admin.from("brand").select("id, name").eq("tenant_id", tenant.id)).data as { id: string; name: string }[];
  const skuId = new Map(((await admin.from("sku").select("id, code").eq("tenant_id", tenant.id)).data as { id: string; code: string }[]).map((s) => [s.code, s.id]));
  const brandId = new Map([
    ["sun", brands.find((b) => b.name === "Sunrise Biscuits")?.id],
    ["kir", brands.find((b) => b.name === "Kiran Home Care")?.id],
    ["nir", brands.find((b) => b.name === "Nirmal Dairy")?.id],
  ]);
  if (skuId.size === 0) throw new Error("Import the item master first.");

  const map = (list: { circularText: string; skuIds: string[] }[]) =>
    list.map((m) => ({ wording: m.circularText, skuIds: m.skuIds.map((c) => skuId.get(c)!), via: "match" }));

  let made = 0;
  for (const s of sampleSchemes) {
    if (!s.rule) continue;
    const brand = brandId.get(s.brandId)!;
    const scheme = await admin.from("scheme").insert({ tenant_id: tenant.id, brand_id: brand, scheme_code: s.schemeCode }).select("id");
    const schemeId = (scheme.data as { id: string }[])[0].id;
    const saved = await admin.from("scheme_rule_version").insert({
      tenant_id: tenant.id,
      scheme_id: schemeId,
      version: s.version,
      status: "confirmed",
      scheme_type: s.rule.type,
      rule: s.rule,
      mapping: { covered: map(s.covered), excluded: map(s.excluded), free: null },
      draft: { type: s.rule.type, fields: {}, transcript: null },
      confirmed_by: owner.user_id,
      confirmed_at: new Date().toISOString(),
    });
    if (saved.error) throw new Error(`${s.schemeCode}: ${saved.error.message}`);
    made++;
  }
  return made;
}
