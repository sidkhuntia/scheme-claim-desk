import "server-only";
import { buildEvidence, type EvidenceView } from "@/components/evidence/model";
import type { userClient } from "@/lib/db";
import { rows } from "@/lib/data";
import { loadLatestRun, loadLinesByIds, loadResultFor, loadRuleVersion } from "@/imports/store";

type Db = Awaited<ReturnType<typeof userClient>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isLineId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

// The evidence for an invoice line in the latest check, or null when the id is not a line of this
// distributor or the line has no stored result. Tenant scope comes from the user's own client, so
// another distributor's line id simply finds nothing.
export async function loadEvidence(db: Db, invoiceLineId: string): Promise<EvidenceView | null> {
  if (!isLineId(invoiceLineId)) return null;
  const run = await loadLatestRun(db);
  if (!run) return null;
  const [result, [stored]] = await Promise.all([loadResultFor(db, run.id, invoiceLineId), loadLinesByIds(db, [invoiceLineId])]);
  if (!result || !stored) return null;
  const [version, sku] = await Promise.all([
    result.ruleVersionId ? loadRuleVersion(db, result.ruleVersionId) : Promise.resolve(null),
    db.from("sku").select("name").eq("id", stored.line.skuId).limit(1),
  ]);
  const item = rows<{ name: string }>(sku.data)[0]?.name ?? "Item";
  return buildEvidence({
    result: { ...result, detail: result.detail ?? undefined },
    line: stored.line,
    retailer: stored.retailerName,
    item,
    version: version ? { id: version.id, schemeCode: version.schemeCode, version: version.version, rule: version.rule } : null,
  });
}
