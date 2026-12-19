import "server-only";
import { chunks } from "@/lib/data";
import type { adminClient } from "@/lib/admin";
import { brands, DISTRIBUTOR, retailers, skus } from "@/sample/catalogue";
import { circularPages, circulars } from "@/sample/circulars";
import { buildSample } from "@/sample/invoices";
import { sampleSchemes } from "@/sample/schemes";
import { draftOf } from "./draft";

type Admin = ReturnType<typeof adminClient>;

export type Ids = { brand: Map<string, string>; sku: Map<string, string>; retailer: Map<string, string> };

const ids = (data: unknown) => (data as { id: string }[] | null) ?? [];

async function insertAll(admin: Admin, table: string, records: Record<string, unknown>[], size = 500) {
  const out: { id: string; [k: string]: unknown }[] = [];
  for (const part of chunks(records, size)) {
    const saved = await admin.from(table).insert(part).select("*");
    if (saved.error) throw new Error(`${table}: ${saved.error.message}`);
    out.push(...(saved.data as { id: string }[]));
  }
  return out;
}

// The distributor's item master and retailers, as an item master import and a first register
// import would leave them.
export async function seedCatalogue(admin: Admin, tenantId: string): Promise<Ids> {
  const brand = new Map<string, string>();
  for (const row of await insertAll(admin, "brand", brands.map((b) => ({ tenant_id: tenantId, name: b.name })))) {
    brand.set(brands.find((b) => b.name === row.name)!.id, row.id);
  }
  const sku = new Map<string, string>();
  const skuRows = skus.map((s) => ({
    tenant_id: tenantId,
    brand_id: brand.get(s.brandId),
    code: s.id,
    name: s.name,
    pack_size: s.packSize,
    unit: s.unit,
    mrp_paise: Math.round(s.casePaise * 1.18),
  }));
  for (const row of await insertAll(admin, "sku", skuRows)) sku.set(String(row.code), row.id);
  const retailer = new Map<string, string>();
  for (const row of await insertAll(admin, "retailer", retailers.map((r) => ({ tenant_id: tenantId, name: r.name, city: r.city })))) {
    retailer.set(retailers.find((r) => r.name === row.name)!.id, row.id);
  }
  return { brand, sku, retailer };
}

// October to the 27th of December, which is what the sample distributor has imported.
export async function seedHistory(admin: Admin, tenantId: string, ref: Ids): Promise<number> {
  const lines = buildSample().history;
  const batch = ids((await admin.from("import_batch").insert({ tenant_id: tenantId, file_name: "sales-register-oct-dec.csv", line_count: lines.length }).select("id")).data)[0];
  const byVoucher = Map.groupBy(lines, (l) => l.voucherNo);
  const invoices = await insertAll(
    admin,
    "invoice",
    [...byVoucher.values()].map((ls) => ({ tenant_id: tenantId, voucher_no: ls[0].voucherNo, invoice_date: ls[0].date, retailer_id: ref.retailer.get(ls[0].retailerId), import_batch_id: batch?.id })),
  );
  const invoiceId = new Map(invoices.map((i) => [String(i.voucher_no), i.id]));
  await insertAll(
    admin,
    "invoice_line",
    lines.map((l) => ({
      tenant_id: tenantId,
      invoice_id: invoiceId.get(l.voucherNo),
      line_no: l.lineNo,
      sku_id: ref.sku.get(l.skuId),
      brand_id: ref.brand.get(l.brandId),
      quantity: l.quantity,
      free_quantity: l.freeQuantity,
      rate_paise: l.ratePaise,
      gross_paise: l.grossPaise,
      gst_paise: l.gstPaise,
      discount_given_paise: l.discountGivenPaise,
    })),
  );
  return lines.length;
}

// Every sample circular as a read circular, and every scheme it describes as a confirmed rule, the
// way a person would have left them after going through each rule card.
export async function seedRules(admin: Admin, tenantId: string, userId: string, ref: Ids): Promise<number> {
  const circularId = new Map<string, string>();
  for (const c of circulars) {
    const pages = circularPages(c).map((text, i) => ({ page: i + 1, text }));
    const saved = await admin
      .from("circular")
      .insert({
        tenant_id: tenantId,
        brand_id: ref.brand.get(c.brandId),
        file_name: c.file,
        content_type: c.kind === "photo" ? "image/jpeg" : "application/pdf",
        pages,
        has_text_layer: c.kind === "pdf",
        status: "read",
        uploaded_by: userId,
      })
      .select("id");
    const id = ids(saved.data)[0]?.id;
    if (!id) throw new Error(`circular: ${saved.error?.message}`);
    circularId.set(c.id, id);
  }

  const map = (list: { circularText: string; skuIds: string[] }[]) =>
    list.map((m) => ({ wording: m.circularText, skuIds: m.skuIds.map((code) => ref.sku.get(code)), via: "match" }));

  let made = 0;
  for (const s of sampleSchemes) {
    if (!s.rule) continue;
    const scheme = await admin.from("scheme").insert({ tenant_id: tenantId, brand_id: ref.brand.get(s.brandId), scheme_code: s.schemeCode }).select("id");
    const schemeId = ids(scheme.data)[0]?.id;
    if (!schemeId) throw new Error(`scheme: ${scheme.error?.message}`);
    const saved = await admin.from("scheme_rule_version").insert({
      tenant_id: tenantId,
      scheme_id: schemeId,
      circular_id: circularId.get(s.circularId),
      version: s.version,
      status: "confirmed",
      scheme_type: s.rule.type,
      rule: s.rule,
      draft: draftOf(s.rule),
      mapping: { covered: map(s.covered), excluded: map(s.excluded), free: null },
      confirmed_by: userId,
      confirmed_at: new Date().toISOString(),
    });
    if (saved.error) throw new Error(`${s.schemeCode}: ${saved.error.message}`);
    made++;
  }
  return made;
}

// The claims filed for October and November, with the short payments the brands left.
export async function seedFiledClaims(admin: Admin, tenantId: string): Promise<number> {
  const schemes = (await admin.from("scheme").select("id, scheme_code").eq("tenant_id", tenantId)).data as { id: string; scheme_code: string }[];
  const versions = (await admin.from("scheme_rule_version").select("id, scheme_id, version").eq("tenant_id", tenantId)).data as { id: string; scheme_id: string; version: number }[];
  const versionFor = new Map<string, string>();
  for (const s of sampleSchemes) {
    const scheme = schemes.find((x) => x.scheme_code === s.schemeCode);
    const v = versions.find((x) => x.scheme_id === scheme?.id && x.version === s.version);
    if (v) versionFor.set(s.versionId, v.id);
  }

  const lineId = new Map<string, string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("invoice_line").select("id, line_no, invoice(voucher_no)").eq("tenant_id", tenantId).order("id").range(from, from + 999);
    const list = data as { id: string; line_no: number; invoice: { voucher_no: string } | { voucher_no: string }[] }[];
    for (const l of list) lineId.set(`${(Array.isArray(l.invoice) ? l.invoice[0] : l.invoice).voucher_no}#${l.line_no}`, l.id);
    if (list.length < 1000) break;
  }

  let made = 0;
  for (const c of buildSample().claims) {
    const versionId = versionFor.get(c.ruleVersionId);
    if (!versionId) throw new Error(`The scheme for ${c.ruleVersionId} is not confirmed.`);
    const [y, m] = c.period.split("-").map(Number);
    const claim = await admin
      .from("claim")
      .insert({
        tenant_id: tenantId,
        rule_version_id: versionId,
        period: c.period,
        status: c.status,
        total_paise: c.totalPaise,
        settled_paise: c.settledPaise,
        filed_at: new Date(Date.UTC(y, m, 5)).toISOString(),
      })
      .select("id");
    const claimId = ids(claim.data)[0]?.id;
    if (!claimId) throw new Error(`claim ${c.period}: ${claim.error?.message}`);
    await insertAll(
      admin,
      "claim_line",
      c.lines.map((l) => ({ tenant_id: tenantId, claim_id: claimId, invoice_line_id: lineId.get(l.lineKey), amount_paise: l.amountPaise, clause: l.clause })),
    );
    made++;
  }
  return made;
}

export const DEMO_NAME = DISTRIBUTOR.name;

// Removes the demo distributor the user belongs to and makes a new empty one, so the demo can be
// put back to its starting point. Only a tenant flagged as a demo is ever deleted.
export async function freshDemoTenant(admin: Admin, userId: string): Promise<string> {
  const memberships = (await admin.from("membership").select("tenant_id").eq("user_id", userId)).data as { tenant_id: string }[] | null;
  for (const m of memberships ?? []) await admin.from("tenant").delete().eq("id", m.tenant_id).eq("is_demo", true);
  const made = await admin.from("tenant").insert({ name: DEMO_NAME, is_demo: true }).select("id");
  const tenantId = ids(made.data)[0]?.id;
  if (!tenantId) throw new Error(`tenant: ${made.error?.message}`);
  const joined = await admin.from("membership").insert({ tenant_id: tenantId, user_id: userId, role: "owner" });
  if (joined.error) {
    await admin.from("tenant").delete().eq("id", tenantId).eq("is_demo", true);
    throw new Error(`membership: ${joined.error.message}`);
  }
  return tenantId;
}
