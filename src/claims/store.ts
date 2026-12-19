import "server-only";
import { buildClaims, lineKey, type LineResult } from "@/engine";
import { chunks, fetchAll, rows } from "@/lib/data";
import type { userClient } from "@/lib/db";
import { loadCatalogueSkus, loadLatestRun, loadLines, loadLinesByIds, loadResults } from "@/imports/store";
import { awaitingPayment } from "./awaiting";
import { figures, statusAfterPayment } from "./figures";
import type { SupportLine } from "./support";
import type { ClaimStatus } from "./types";

type Db = Awaited<ReturnType<typeof userClient>>;

export type VersionInfo = { id: string; schemeCode: string; version: number; brandId: string; brandName: string; deadline: string | null };

// Every scheme version of the distributor, including older ones that a claim may still rest on.
export async function loadVersionInfo(db: Db): Promise<Map<string, VersionInfo>> {
  const [versions, schemes, brands] = await Promise.all([
    fetchAll<{ id: string; scheme_id: string; version: number; rule: { claimDeadline?: { value?: string } } | null }>((a, b) =>
      db.from("scheme_rule_version").select("id, scheme_id, version, rule").eq("status", "confirmed").order("id").range(a, b),
    ),
    fetchAll<{ id: string; scheme_code: string; brand_id: string }>((a, b) => db.from("scheme").select("id, scheme_code, brand_id").order("id").range(a, b)),
    fetchAll<{ id: string; name: string }>((a, b) => db.from("brand").select("id, name").order("id").range(a, b)),
  ]);
  const scheme = new Map(schemes.map((s) => [s.id, s]));
  const brand = new Map(brands.map((b) => [b.id, b.name]));
  const out = new Map<string, VersionInfo>();
  for (const v of versions) {
    const s = scheme.get(v.scheme_id);
    if (!s) continue;
    out.set(v.id, {
      id: v.id,
      schemeCode: s.scheme_code,
      version: v.version,
      brandId: s.brand_id,
      brandName: brand.get(s.brand_id) ?? "Brand",
      deadline: v.rule?.claimDeadline?.value ?? null,
    });
  }
  return out;
}

export type ClaimRow = {
  id: string;
  ruleVersionId: string;
  period: string;
  part: number;
  status: ClaimStatus;
  deadline: string | null;
  totalPaise: number;
  settledPaise: number;
  filedAt: string | null;
};

const toClaim = (r: Record<string, unknown>): ClaimRow => ({
  id: r.id as string,
  ruleVersionId: r.rule_version_id as string,
  period: r.period as string,
  part: Number(r.part),
  status: r.status as ClaimStatus,
  deadline: (r.deadline as string | null) ?? null,
  totalPaise: Number(r.total_paise),
  settledPaise: Number(r.settled_paise),
  filedAt: (r.filed_at as string | null) ?? null,
});

const CLAIM_COLUMNS = "id, rule_version_id, period, part, status, deadline, total_paise, settled_paise, filed_at";

export async function loadClaims(db: Db): Promise<ClaimRow[]> {
  const list = await fetchAll<Record<string, unknown>>((a, b) => db.from("claim").select(CLAIM_COLUMNS).order("period", { ascending: false }).order("id").range(a, b));
  return list.map(toClaim);
}

export async function loadClaim(db: Db, id: string): Promise<ClaimRow | null> {
  const { data } = await db.from("claim").select(CLAIM_COLUMNS).eq("id", id).limit(1);
  const r = rows<Record<string, unknown>>(data)[0];
  return r ? toClaim(r) : null;
}

export async function loadFiledLineIds(db: Db): Promise<Set<string>> {
  const filed = (await loadClaims(db)).filter((c) => c.status !== "draft").map((c) => c.id);
  const ids = new Set<string>();
  for (const part of chunks(filed, 25)) {
    const list = await fetchAll<{ invoice_line_id: string }>((a, b) => db.from("claim_line").select("invoice_line_id").in("claim_id", part).order("id").range(a, b));
    for (const l of list) ids.add(l.invoice_line_id);
  }
  return ids;
}

export type BuildSummary = { claims: number; lines: number; totalPaise: number; supplements: number };

export type PlannedClaim = {
  ruleVersionId: string;
  month: string;
  // 1 for a scheme and month not filed before; above 1 adds to a month already filed.
  part: number;
  lines: { lineKey: string; amountPaise: number; clause: unknown }[];
  totalPaise: number;
};

type Plan = { drafts: ClaimRow[]; planned: PlannedClaim[]; idByKey: Map<string, string> };

// What building would make, without writing anything: the claims for every scheme and month from
// the latest check, leaving out lines already in a filed claim. Shared by the preview and the build,
// so what a person is shown is what is created.
async function planClaims(db: Db): Promise<{ ok: true; plan: Plan; runId: string } | { ok: false; message: string }> {
  const run = await loadLatestRun(db);
  if (!run) return { ok: false, message: "Check the invoices first. Claims are built from the latest check." };

  const [stored, results, existing] = await Promise.all([loadLines(db), loadResults(db, run.id), loadClaims(db)]);
  const lineById = new Map(stored.map((s) => [s.id, s]));
  const filedIds = await loadFiledLineIds(db);
  const alreadyClaimed = new Set<string>();
  for (const id of filedIds) {
    const s = lineById.get(id);
    if (s) alreadyClaimed.add(lineKey(s.line));
  }

  const asResults: LineResult[] = results.flatMap((r) => {
    const s = lineById.get(r.invoiceLineId);
    if (!s || r.ruleVersionId === null) return [];
    return [{ ...r, lineKey: lineKey(s.line), detail: r.detail ?? undefined }];
  });
  const idByKey = new Map(stored.map((s) => [lineKey(s.line), s.id]));
  const built = buildClaims(asResults, stored.map((s) => s.line), alreadyClaimed);

  const filedParts = new Map<string, number>();
  for (const c of existing) {
    if (c.status === "draft") continue;
    const key = `${c.ruleVersionId}|${c.period}`;
    filedParts.set(key, Math.max(filedParts.get(key) ?? 0, c.part));
  }
  const planned: PlannedClaim[] = built.map((claim) => ({
    ruleVersionId: claim.ruleVersionId,
    month: claim.month,
    part: (filedParts.get(`${claim.ruleVersionId}|${claim.month}`) ?? 0) + 1,
    lines: claim.lines,
    totalPaise: claim.totalPaise,
  }));
  return { ok: true, plan: { drafts: existing.filter((c) => c.status === "draft"), planned, idByKey }, runId: run.id };
}

export type ClaimPreviewRow = { ruleVersionId: string; schemeCode: string; brandName: string; month: string; part: number; lines: number; totalPaise: number };
export type ClaimPreview = { rows: ClaimPreviewRow[]; replacesDrafts: number };

// The claims a build would make, for the person to read before anything is created.
export async function previewDraftClaims(db: Db): Promise<{ ok: true; preview: ClaimPreview } | { ok: false; message: string }> {
  const planned = await planClaims(db);
  if (!planned.ok) return planned;
  const versions = await loadVersionInfo(db);
  return {
    ok: true,
    preview: {
      replacesDrafts: planned.plan.drafts.length,
      rows: planned.plan.planned.map((c) => {
        const v = versions.get(c.ruleVersionId);
        return { ruleVersionId: c.ruleVersionId, schemeCode: v?.schemeCode ?? "Scheme", brandName: v?.brandName ?? "", month: c.month, part: c.part, lines: c.lines.length, totalPaise: c.totalPaise };
      }),
    },
  };
}

// Builds a draft claim for every scheme and month from the latest check. Drafts are made again
// from scratch each time, so they always match the latest check. A filed claim is never touched
// and its lines are never claimed twice. Lines of a month that is already filed, because they were
// missed or changed since, go into a supplementary claim for that scheme and month.
export async function buildDraftClaims(db: Db, tenantId: string): Promise<{ ok: true; summary: BuildSummary } | { ok: false; message: string }> {
  const planned = await planClaims(db);
  if (!planned.ok) return planned;
  const { drafts, planned: claims, idByKey } = planned.plan;
  const versions = await loadVersionInfo(db);

  for (const part of chunks(drafts.map((d) => d.id), 25)) {
    const gone = await db.from("claim").delete().in("id", part);
    if (gone.error) return { ok: false, message: "Could not replace the draft claims. Try again." };
  }

  const summary: BuildSummary = { claims: 0, lines: 0, totalPaise: 0, supplements: 0 };
  for (const claim of claims) {
    if (claim.part > 1) summary.supplements++;
    const made = await db
      .from("claim")
      .insert({
        tenant_id: tenantId,
        rule_version_id: claim.ruleVersionId,
        period: claim.month,
        part: claim.part,
        status: "draft",
        deadline: versions.get(claim.ruleVersionId)?.deadline ?? null,
        total_paise: claim.totalPaise,
      })
      .select("id");
    const claimId = rows<{ id: string }>(made.data)[0]?.id;
    if (!claimId) return { ok: false, message: "Could not save a claim. Try again." };
    for (const part of chunks(claim.lines, 500)) {
      const saved = await db.from("claim_line").insert(
        part.map((l) => ({ tenant_id: tenantId, claim_id: claimId, invoice_line_id: idByKey.get(l.lineKey)!, amount_paise: l.amountPaise, clause: l.clause })),
      );
      if (saved.error) return { ok: false, message: "Could not save the claim lines. Try again." };
    }
    summary.claims++;
    summary.lines += claim.lines.length;
    summary.totalPaise += claim.totalPaise;
  }
  return { ok: true, summary };
}

export async function loadSupportLines(db: Db, claim: Pick<ClaimRow, "id" | "totalPaise">): Promise<SupportLine[]> {
  const claimLines = await fetchAll<{ invoice_line_id: string; amount_paise: number; clause: { quote?: string; page?: number } | null }>((a, b) =>
    db.from("claim_line").select("invoice_line_id, amount_paise, clause").eq("claim_id", claim.id).order("id").range(a, b),
  );
  if (!claimLines.length || claimLines.reduce((sum, line) => sum + Number(line.amount_paise), 0) !== claim.totalPaise) {
    throw new Error("Claim support does not reconcile with the saved total.");
  }
  const [stored, skus] = await Promise.all([loadLinesByIds(db, claimLines.map((l) => l.invoice_line_id)), loadCatalogueSkus(db)]);
  const byId = new Map(stored.map((s) => [s.id, s]));
  const skuName = new Map(skus.map((s) => [s.id, s.name]));
  return claimLines.flatMap((c): SupportLine[] => {
    const s = byId.get(c.invoice_line_id);
    if (!s) throw new Error("Missing invoice evidence for a claim line.");
    return [
      {
        invoiceLineId: c.invoice_line_id,
        retailer: s.retailerName,
        voucherNo: s.line.voucherNo,
        date: s.line.date,
        item: skuName.get(s.line.skuId) ?? "Item",
        quantity: s.line.quantity,
        grossPaise: s.line.grossPaise,
        discountGivenPaise: s.line.discountGivenPaise,
        amountPaise: Number(c.amount_paise),
        clauseQuote: c.clause?.quote ?? null,
        clausePage: c.clause?.page ?? null,
      },
    ];
  });
}

export async function markFiled(db: Db, id: string): Promise<boolean> {
  const done = await db.from("claim").update({ status: "filed", filed_at: new Date().toISOString() }).eq("id", id).eq("status", "draft").select("id");
  return rows(done.data).length === 1;
}

export async function recordPayment(db: Db, claim: ClaimRow, paidPaise: number): Promise<boolean> {
  if (claim.status === "draft") return false;
  const done = await db
    .from("claim")
    .update({ settled_paise: paidPaise, status: statusAfterPayment(claim.totalPaise, paidPaise) })
    .eq("id", claim.id)
    .select("id");
  return rows(done.data).length === 1;
}

export async function markDisputed(db: Db, claim: ClaimRow): Promise<boolean> {
  if (claim.status === "draft") return false;
  const done = await db.from("claim").update({ status: "disputed" }).eq("id", claim.id).select("id");
  return rows(done.data).length === 1;
}

export async function loadDashboard(db: Db) {
  const [run, versions, claims, filedLineIds] = await Promise.all([loadLatestRun(db), loadVersionInfo(db), loadClaims(db), loadFiledLineIds(db)]);
  const results = run ? await loadResults(db, run.id) : [];
  const brandOf = (versionId: string | null) => (versionId ? versions.get(versionId)?.brandId : undefined);
  const figs = figures({
    results: results.flatMap((r) => {
      const brandId = brandOf(r.ruleVersionId);
      return brandId ? [{ invoiceLineId: r.invoiceLineId, brandId, claimablePaise: r.claimablePaise }] : [];
    }),
    filedLineIds,
    claims: claims.flatMap((c) => {
      const brandId = brandOf(c.ruleVersionId);
      return brandId ? [{ brandId, status: c.status, totalPaise: c.totalPaise, settledPaise: c.settledPaise }] : [];
    }),
  });
  const brandNames = new Map([...versions.values()].map((v) => [v.brandId, v.brandName]));
  // Lines whose discount the schemes do not allow. These are lines, never invoices: one invoice can have several.
  const flagged = results.filter((r) => r.status === "benefit_mismatch" || r.status === "outside_window" || r.status === "sku_not_covered");
  const review = {
    lines: flagged.length,
    // Given beyond what the schemes allow. Potential excess, kept apart from what brands owe.
    excessPaise: flagged.reduce((n, r) => n + Math.max(0, r.variancePaise), 0),
  };
  return { run, figs, brandNames, claims, versions, review, awaiting: awaitingPayment(claims) };
}
