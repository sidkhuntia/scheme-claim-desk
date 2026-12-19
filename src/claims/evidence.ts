import "server-only";
import { buildClaimLineEvidence, type EvidenceView } from "@/components/evidence/model";
import { rows } from "@/lib/data";
import type { userClient } from "@/lib/db";
import { loadLatestRun, loadLinesByIds, loadResultFor, loadRuleVersion } from "@/imports/store";
import { isLineId } from "@/results/evidence";
import type { ClaimRow } from "./store";

type Db = Awaited<ReturnType<typeof userClient>>;

// The evidence for one line of a claim, or null when the line is not in this claim. The claim's own
// scheme version and recorded quotation are used, so a later check or a revised scheme cannot change
// what a filed claim shows.
export async function loadClaimEvidence(db: Db, claim: ClaimRow, invoiceLineId: string): Promise<EvidenceView | null> {
  if (!isLineId(invoiceLineId)) return null;
  const { data } = await db
    .from("claim_line")
    .select("amount_paise, clause")
    .eq("claim_id", claim.id)
    .eq("invoice_line_id", invoiceLineId)
    .limit(1);
  const claimLine = rows<{ amount_paise: number; clause: { quote: string; page: number; source: "verified" | "user"; field: string } | null }>(data)[0];
  if (!claimLine) return null;

  const run = await loadLatestRun(db);
  const [[stored], latest, version] = await Promise.all([
    loadLinesByIds(db, [invoiceLineId]),
    run ? loadResultFor(db, run.id, invoiceLineId) : Promise.resolve(null),
    loadRuleVersion(db, claim.ruleVersionId),
  ]);
  if (!stored) return null;
  const sku = await db.from("sku").select("name").eq("id", stored.line.skuId).limit(1);
  return buildClaimLineEvidence({
    claimLine: { amountPaise: Number(claimLine.amount_paise), clause: claimLine.clause },
    line: stored.line,
    retailer: stored.retailerName,
    item: rows<{ name: string }>(sku.data)[0]?.name ?? "Item",
    version: version ? { id: version.id, schemeCode: version.schemeCode, version: version.version, rule: version.rule } : null,
    latest: latest ? { ...latest, detail: latest.detail ?? undefined } : null,
  });
}
