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
  const { seedRules } = await import("../src/demo/seed");
  const { brands } = await import("../src/sample/catalogue");
  const admin = adminClient();

  const tenant = ((await admin.from("tenant").select("id").eq("name", tenantName).limit(1)).data as { id: string }[])[0];
  if (!tenant) throw new Error(`No distributor is named "${tenantName}".`);
  const owner = ((await admin.from("membership").select("user_id").eq("tenant_id", tenant.id).limit(1)).data as { user_id: string }[])[0];
  const names = (await admin.from("brand").select("id, name").eq("tenant_id", tenant.id)).data as { id: string; name: string }[];
  const sku = new Map(((await admin.from("sku").select("id, code").eq("tenant_id", tenant.id)).data as { id: string; code: string }[]).map((s) => [s.code, s.id]));
  if (sku.size === 0) throw new Error("Import the item master first.");
  const brand = new Map(brands.map((b) => [b.id, names.find((n) => n.name === b.name)!.id]));
  return seedRules(admin, tenant.id, owner.user_id, { brand, sku, retailer: new Map() });
}
