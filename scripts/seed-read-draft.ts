import { readFileSync } from "node:fs";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
process.env.AMPLIFY_BACKEND_URL = local.endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
process.env.AWS_ACCESS_KEY_ID = "local";
process.env.AWS_SECRET_ACCESS_KEY = "local";
process.env.AWS_REGION = "us-east-1";
delete process.env.AWS_PROFILE;

// Saves what a model reading of a sample circular would give, as a draft on the tenant's rule
// card, through the same tables a real upload writes. Local stack only.
export async function seedReadDraft(tenantName: string, circularId: string, brandName: string, transcribe: boolean) {
  const { adminClient } = await import("../src/lib/admin");
  const { buildDraft } = await import("../src/intake/draft");
  const { normaliseReading } = await import("../src/intake/wire");
  const { startState } = await import("../src/intake/state");
  const { circular, modelAnswer } = await import("../src/intake/__fixtures__/circulars");
  const { skus } = await import("../src/sample/catalogue");

  const admin = adminClient();
  const c = circular(circularId);
  const tenant = (await admin.from("tenant").select("id").eq("name", tenantName).limit(1)).data as { id: string }[];
  if (!tenant[0]) throw new Error(`No distributor is named "${tenantName}".`);
  const brand = (await admin.from("brand").select("id, name").eq("tenant_id", tenant[0].id).eq("name", brandName).limit(1)).data as { id: string; name: string }[];
  if (!brand[0]) throw new Error(`${brandName} is not in the catalogue yet.`);
  const rows = (await admin.from("sku").select("id, code").eq("brand_id", brand[0].id)).data as { id: string; code: string }[];
  const catalogue = rows.map((r) => ({ id: r.id, name: skus.find((s) => s.id === r.code)!.name }));

  const draft = buildDraft(normaliseReading(modelAnswer(circularId, transcribe)), c.document);
  const state = startState(draft, { catalogue, brandName });
  const pages = !c.document.hasTextLayer && draft.transcript ? [{ page: 1, text: draft.transcript }] : c.document.pages;

  const circ = await admin.from("circular").insert({
    tenant_id: tenant[0].id, brand_id: brand[0].id, file_name: `${circularId}.sample`, content_type: c.contentType,
    pages, has_text_layer: c.document.hasTextLayer, status: "read", uploaded_by: (await admin.from("membership").select("user_id").eq("tenant_id", tenant[0].id).limit(1)).data![0].user_id,
  }).select("id");
  const circId = (circ.data as { id: string }[])[0].id;
  const code = (draft.fields.schemeCode?.value as string | undefined) ?? `UNREAD-${circId.slice(0, 8)}`;
  const scheme = await admin.from("scheme").insert({ tenant_id: tenant[0].id, brand_id: brand[0].id, scheme_code: code }).select("id");
  const ver = await admin.from("scheme_rule_version").insert({
    tenant_id: tenant[0].id, scheme_id: (scheme.data as { id: string }[])[0].id, circular_id: circId, version: 1,
    status: "draft", scheme_type: draft.type, draft: state.draft, mapping: state.mapping,
  }).select("id");
  return (ver.data as { id: string }[])[0].id;
}
