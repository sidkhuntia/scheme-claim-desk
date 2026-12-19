import "server-only";
import type { userClient } from "@/lib/db";
import type { ExtractedDocument } from "@/lib/clause/types";
import { toRule, type Draft } from "./draft";
import { benefitSummary } from "./review";
import type { CatalogueItem, MappingSet } from "./mapping";
import { readiness, type IntakeState } from "./state";

type Db = Awaited<ReturnType<typeof userClient>>;

const rows = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export type Brand = { id: string; name: string };

export async function listBrands(db: Db): Promise<Brand[]> {
  const { data } = await db.from("brand").select("id, name").order("name");
  return rows<Brand>(data);
}

export async function loadCatalogue(db: Db, brandId: string): Promise<CatalogueItem[]> {
  const { data } = await db.from("sku").select("id, name").eq("brand_id", brandId).order("code");
  return rows<CatalogueItem>(data);
}

export type VersionView = {
  id: string;
  version: number;
  status: "draft" | "confirmed" | "unsupported";
  schemeId: string;
  schemeCode: string;
  brand: Brand;
  circular: {
    id: string;
    fileName: string;
    contentType: string;
    s3Key: string | null;
    document: ExtractedDocument;
  } | null;
  state: IntakeState;
};

type VersionRow = {
  id: string;
  version: number;
  status: VersionView["status"];
  scheme_id: string;
  circular_id: string | null;
  draft: Draft | null;
  mapping: MappingSet | null;
};

export async function loadVersion(db: Db, id: string): Promise<VersionView | null> {
  const found = await db
    .from("scheme_rule_version")
    .select("id, version, status, scheme_id, circular_id, draft, mapping")
    .eq("id", id)
    .limit(1);
  const row = rows<VersionRow>(found.data)[0];
  if (!row || !row.draft) return null;

  const [schemeRes, circularRes] = await Promise.all([
    db.from("scheme").select("scheme_code, brand_id").eq("id", row.scheme_id).limit(1),
    row.circular_id
      ? db
          .from("circular")
          .select("id, file_name, content_type, s3_key, pages, has_text_layer")
          .eq("id", row.circular_id)
          .limit(1)
      : Promise.resolve({ data: [] }),
  ]);
  const scheme = rows<{ scheme_code: string; brand_id: string }>(schemeRes.data)[0];
  if (!scheme) return null;
  const brandRes = await db.from("brand").select("id, name").eq("id", scheme.brand_id).limit(1);
  const brand = rows<Brand>(brandRes.data)[0];
  if (!brand) return null;

  const c = rows<{
    id: string;
    file_name: string;
    content_type: string;
    s3_key: string | null;
    pages: { page: number; text: string }[] | null;
    has_text_layer: boolean | null;
  }>(circularRes.data)[0];

  return {
    id: row.id,
    version: row.version,
    status: row.status,
    schemeId: row.scheme_id,
    schemeCode: scheme.scheme_code,
    brand,
    circular: c
      ? {
          id: c.id,
          fileName: c.file_name,
          contentType: c.content_type,
          s3Key: c.s3_key,
          document: { pages: c.pages ?? [], hasTextLayer: c.has_text_layer ?? false },
        }
      : null,
    state: { draft: row.draft, mapping: row.mapping ?? { covered: [], excluded: [], free: null } },
  };
}

export type VersionListItem = {
  id: string;
  version: number;
  status: VersionView["status"];
  schemeCode: string;
  brandName: string;
  validFrom: string | null;
  validTo: string | null;
  claimDeadline: string | null;
  benefit: string | null;
  // How many versions this scheme has, this one included.
  revisions: number;
  schemeId: string;
};

export async function listVersions(db: Db): Promise<VersionListItem[]> {
  const [versions, schemes, brands] = await Promise.all([
    db.from("scheme_rule_version").select("id, version, status, scheme_id, draft, rule").order("created_at", { ascending: false }),
    db.from("scheme").select("id, scheme_code, brand_id"),
    db.from("brand").select("id, name"),
  ]);
  const schemeById = new Map(rows<{ id: string; scheme_code: string; brand_id: string }>(schemes.data).map((s) => [s.id, s]));
  const brandName = new Map(rows<Brand>(brands.data).map((b) => [b.id, b.name]));

  const all = rows<VersionRow & { rule: { validFrom?: { value: string }; validTo?: { value: string }; claimDeadline?: { value: string } } | null }>(versions.data);
  const revisions = new Map<string, number>();
  for (const v of all) revisions.set(v.scheme_id, (revisions.get(v.scheme_id) ?? 0) + 1);

  return all.flatMap((v) => {
    const scheme = schemeById.get(v.scheme_id);
    if (!scheme) return [];
    const fields = v.draft?.fields ?? {};
    return [
      {
        id: v.id,
        version: v.version,
        status: v.status,
        schemeId: v.scheme_id,
        schemeCode: scheme.scheme_code,
        brandName: brandName.get(scheme.brand_id) ?? "",
        validFrom: (v.rule?.validFrom?.value ?? (fields.validFrom?.value as string | undefined)) ?? null,
        validTo: (v.rule?.validTo?.value ?? (fields.validTo?.value as string | undefined)) ?? null,
        claimDeadline: (v.rule?.claimDeadline?.value ?? (fields.claimDeadline?.value as string | undefined)) ?? null,
        benefit: v.draft ? benefitSummary(v.draft) : null,
        revisions: revisions.get(v.scheme_id) ?? 1,
      },
    ];
  });
}

// The scheme this circular belongs to: an existing scheme with the same code for the brand (the
// new version is its next one), or a new one. A circular whose code could not be read gets a
// placeholder code until the person types it.
async function schemeFor(db: Db, tenantId: string, brandId: string, draft: Draft, circularId: string) {
  const code = (draft.fields.schemeCode?.value as string | undefined) ?? `UNREAD-${circularId.slice(0, 8)}`;
  const existing = await db.from("scheme").select("id").eq("brand_id", brandId).eq("scheme_code", code).limit(1);
  const found = rows<{ id: string }>(existing.data)[0];
  if (found) return found.id;
  const made = await db.from("scheme").insert({ tenant_id: tenantId, brand_id: brandId, scheme_code: code }).select("id");
  return rows<{ id: string }>(made.data)[0]?.id ?? null;
}

export type NewCircular = {
  tenantId: string;
  brandId: string;
  fileName: string;
  contentType: string;
  s3Key: string | null;
  document: ExtractedDocument;
  state: IntakeState;
};

// Saves an uploaded circular and the draft read from it. Returns the version to open.
export async function saveCircularDraft(db: Db, input: NewCircular, circularId: string): Promise<string | null> {
  const { tenantId, brandId, state, document } = input;
  const inserted = await db
    .from("circular")
    .insert({
      id: circularId,
      tenant_id: tenantId,
      brand_id: brandId,
      s3_key: input.s3Key,
      file_name: input.fileName,
      content_type: input.contentType,
      pages: document.pages,
      has_text_layer: document.hasTextLayer,
      status: "read",
    })
    .select("id");
  if (!rows(inserted.data)[0]) return null;

  const schemeId = await schemeFor(db, tenantId, brandId, state.draft, circularId);
  if (!schemeId) return null;

  const latest = await db
    .from("scheme_rule_version")
    .select("version")
    .eq("scheme_id", schemeId)
    .order("version", { ascending: false })
    .limit(1);
  const version = (rows<{ version: number }>(latest.data)[0]?.version ?? 0) + 1;

  const made = await db
    .from("scheme_rule_version")
    .insert({
      tenant_id: tenantId,
      scheme_id: schemeId,
      circular_id: circularId,
      version,
      status: "draft",
      scheme_type: state.draft.type,
      draft: state.draft,
      mapping: state.mapping,
    })
    .select("id");
  return rows<{ id: string }>(made.data)[0]?.id ?? null;
}

export async function saveState(db: Db, id: string, state: IntakeState): Promise<boolean> {
  const { data, error } = await db
    .from("scheme_rule_version")
    .update({ scheme_type: state.draft.type, draft: state.draft, mapping: state.mapping })
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  return !error && rows(data).length === 1;
}

export type ConfirmResult = { ok: true } | { ok: false; message: string };

export async function confirmVersion(
  db: Db,
  view: VersionView,
  state: IntakeState,
  userId: string,
  tenantId: string,
): Promise<ConfirmResult> {
  if (view.status !== "draft") return { ok: false, message: "This version is already confirmed." };
  if (!readiness(state).canConfirm) return { ok: false, message: "Some items still need your attention." };
  const rule = toRule(state.draft);
  if (!rule.ok) return { ok: false, message: rule.message };

  const code = rule.rule.schemeCode.value;
  if (code !== view.schemeCode) {
    const clash = await db.from("scheme").select("id").eq("brand_id", view.brand.id).eq("scheme_code", code).neq("id", view.schemeId).limit(1);
    if (rows(clash.data).length > 0) {
      return { ok: false, message: `Scheme code ${code} already exists for ${view.brand.name}. Open that scheme and add this circular as its next version.` };
    }
    const renamed = await db.from("scheme").update({ scheme_code: code }).eq("id", view.schemeId).select("id");
    if (rows(renamed.data).length !== 1) return { ok: false, message: "Could not save the scheme code." };
  }

  const confirmed = await db
    .from("scheme_rule_version")
    .update({
      status: "confirmed",
      rule: rule.rule,
      draft: state.draft,
      mapping: state.mapping,
      scheme_type: state.draft.type,
      confirmed_by: userId,
      confirmed_at: new Date().toISOString(),
    })
    .eq("id", view.id)
    .eq("status", "draft")
    .select("id");
  if (rows(confirmed.data).length !== 1) return { ok: false, message: "Could not confirm this version. Reload and try again." };

  const lists = [...state.mapping.covered, ...state.mapping.excluded, ...(state.mapping.free ? [state.mapping.free] : [])];
  const remembered = lists.flatMap((m) =>
    m.skuIds.map((skuId) => ({
      tenant_id: tenantId,
      brand_id: view.brand.id,
      circular_text: m.wording,
      sku_id: skuId,
      source: m.via === "user" ? "user" : "matched",
    })),
  );
  if (remembered.length > 0) {
    await db.from("sku_mapping").upsert(remembered, { onConflict: "tenant_id,brand_id,circular_text,sku_id", ignoreDuplicates: true });
  }
  return { ok: true };
}

export async function markUnsupported(db: Db, id: string): Promise<boolean> {
  const { data, error } = await db
    .from("scheme_rule_version")
    .update({ status: "unsupported", scheme_type: "unsupported" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  return !error && rows(data).length === 1;
}

// Lists a person chose by hand on earlier circulars of this brand, offered as a starting point.
export async function rememberedMapping(db: Db, brandId: string, wordings: string[]): Promise<Map<string, string[]>> {
  if (wordings.length === 0) return new Map();
  const { data } = await db
    .from("sku_mapping")
    .select("circular_text, sku_id")
    .eq("brand_id", brandId)
    .eq("source", "user")
    .in("circular_text", wordings);
  const out = new Map<string, string[]>();
  for (const r of rows<{ circular_text: string; sku_id: string }>(data)) {
    out.set(r.circular_text, [...(out.get(r.circular_text) ?? []), r.sku_id]);
  }
  return out;
}

// An edit to a confirmed version is a new version: a copy of it, open for changes.
export async function startNextVersion(db: Db, view: VersionView, tenantId: string): Promise<string | null> {
  const latest = await db
    .from("scheme_rule_version")
    .select("version")
    .eq("scheme_id", view.schemeId)
    .order("version", { ascending: false })
    .limit(1);
  const version = (rows<{ version: number }>(latest.data)[0]?.version ?? view.version) + 1;
  const made = await db
    .from("scheme_rule_version")
    .insert({
      tenant_id: tenantId,
      scheme_id: view.schemeId,
      circular_id: view.circular?.id ?? null,
      version,
      status: "draft",
      scheme_type: view.state.draft.type,
      draft: view.state.draft,
      mapping: view.state.mapping,
    })
    .select("id");
  return rows<{ id: string }>(made.data)[0]?.id ?? null;
}

export type SchemeVersionSummary = { id: string; version: number; status: VersionView["status"]; draft: Draft };

// Every version of one scheme, newest first, for comparing a revision with the one before it.
export async function listSchemeVersions(db: Db, schemeId: string): Promise<SchemeVersionSummary[]> {
  const { data } = await db
    .from("scheme_rule_version")
    .select("id, version, status, draft")
    .eq("scheme_id", schemeId)
    .order("version", { ascending: false });
  return rows<{ id: string; version: number; status: VersionView["status"]; draft: Draft | null }>(data).flatMap((r) =>
    r.draft ? [{ id: r.id, version: r.version, status: r.status, draft: r.draft }] : [],
  );
}
