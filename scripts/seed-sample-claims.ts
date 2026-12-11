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
  const { seedFiledClaims } = await import("../src/demo/seed");
  const admin = adminClient();
  const tenant = ((await admin.from("tenant").select("id").eq("name", tenantName).limit(1)).data as { id: string }[])[0];
  if (!tenant) throw new Error(`No distributor is named "${tenantName}".`);
  return seedFiledClaims(admin, tenant.id);
}
