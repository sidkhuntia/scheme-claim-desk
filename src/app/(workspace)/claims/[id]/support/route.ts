import { loadClaim, loadSupportLines, loadVersionInfo } from "@/claims/store";
import { supportCsv, supportXlsx } from "@/claims/support";
import { monthLabel } from "@/claims/types";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant } = await requireTenant();
  const db = await userClient();
  const claim = await loadClaim(db, id);
  if (!claim) return new Response("Not found", { status: 404 });
  const [versions, lines] = await Promise.all([loadVersionInfo(db), loadSupportLines(db, claim).catch((error) => {
    console.error("Claim export unavailable", error instanceof Error ? error.message : "Missing evidence");
    return null;
  })]);
  if (!lines) return new Response("Incomplete claim evidence. Please retry.", { status: 503, headers: { "cache-control": "no-store" } });
  const v = versions.get(claim.ruleVersionId);
  const name = `support-${(v?.schemeCode ?? "claim").toLowerCase()}-${claim.period}`.replace(/[^a-z0-9-]/g, "-");

  if (new URL(request.url).searchParams.get("format") === "csv") {
    return new Response(supportCsv(lines), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}.csv"` },
    });
  }
  const bytes = await supportXlsx(lines, { distributor: tenant.name, brand: v?.brandName ?? "", scheme: v?.schemeCode ?? "", month: monthLabel(claim.period, claim.part) });
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${name}.xlsx"`,
    },
  });
}
