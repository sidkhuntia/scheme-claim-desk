import "server-only";
import type { LineStatus } from "@/engine";
import { fetchAll, rows } from "@/lib/data";
import type { userClient } from "@/lib/db";
import type { StoredResult } from "@/imports/store";
import { effectiveStatuses, PAGE_SIZE, VIEWS, VIEW_STATUSES, type ResultsParams, type View } from "./params";

type Db = Awaited<ReturnType<typeof userClient>>;

export type ResultRow = StoredResult & { voucherNo: string; retailerId: string; brandId: string };

const COLUMNS =
  "invoice_line_id, rule_version_id, status, reason, expected_paise, given_paise, variance_paise, claimable_paise, clause, detail, invoice_line!inner(brand_id, invoice!inner(voucher_no, retailer_id))";

type Filters = Pick<ResultsParams, "q" | "brand" | "scheme">;

// What the brand, scheme and search filters resolve to before the results are read. Done once per
// request, because each is a small lookup and the results query is then a single request.
type Resolved = { versionIds: string[] | null; retailerIds: string[] };

async function resolve(db: Db, f: Filters): Promise<Resolved> {
  let versionIds: string[] | null = null;
  if (f.scheme) {
    const versions = await fetchAll<{ id: string }>((a, b) => db.from("scheme_rule_version").select("id").eq("scheme_id", f.scheme!).order("id").range(a, b));
    versionIds = versions.map((v) => v.id);
  }
  let retailerIds: string[] = [];
  if (f.q) {
    const found = await db.from("retailer").select("id").ilike("name", `%${f.q}%`).limit(300);
    retailerIds = rows<{ id: string }>(found.data).map((r) => r.id);
  }
  return { versionIds, retailerIds };
}

// A filter builder from the Data API; typed loosely because the client's generics do not follow
// the nested select.
type Q = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function apply(query: Q, runId: string, statuses: readonly string[], f: Filters, r: Resolved): Q {
  let q = query.eq("run_id", runId).in("status", [...statuses]);
  if (f.brand) q = q.eq("invoice_line.brand_id", f.brand);
  if (r.versionIds) q = q.in("rule_version_id", r.versionIds.length > 0 ? r.versionIds : ["00000000-0000-0000-0000-000000000000"]);
  if (f.q) {
    const parts = [`voucher_no.ilike.*${f.q}*`];
    if (r.retailerIds.length > 0) parts.push(`retailer_id.in.(${r.retailerIds.join(",")})`);
    q = q.or(parts.join(","), { referencedTable: "invoice_line.invoice" });
  }
  return q;
}

export type ResultsPage = { rows: ResultRow[]; total: number; counts: Record<View, number> };

// One page of results for the current tab and filters, with the size of every tab under the same
// brand, scheme and search filters, so each tab shows what it would hold.
export async function queryResults(db: Db, runId: string, p: ResultsParams): Promise<ResultsPage> {
  const resolved = await resolve(db, p);
  const statuses = effectiveStatuses(p);
  const offset = (p.page - 1) * PAGE_SIZE;

  const countFor = async (view: View): Promise<number> => {
    const inView = VIEW_STATUSES[view];
    const list = p.status ? inView.filter((s) => s === p.status) : inView;
    if (list.length === 0) return 0;
    const res = await apply(db.from("line_result").select("invoice_line_id, invoice_line!inner(invoice!inner(voucher_no))", { count: "exact", head: true }), runId, list, p, resolved);
    return typeof res.count === "number" ? res.count : 0;
  };

  const pageQuery =
    statuses.length === 0
      ? Promise.resolve({ data: [], count: 0 })
      : apply(db.from("line_result").select(COLUMNS, { count: "exact" }), runId, statuses, p, resolved)
          .order("variance_paise", { ascending: false })
          .order("invoice_line_id")
          .range(offset, offset + PAGE_SIZE - 1);

  const [page, ...tabCounts] = await Promise.all([pageQuery, ...VIEWS.map(countFor)]);
  const counts = Object.fromEntries(VIEWS.map((v, i) => [v, tabCounts[i]])) as Record<View, number>;

  type Raw = Record<string, unknown> & { invoice_line: { brand_id: string; invoice: { voucher_no: string; retailer_id: string } | { voucher_no: string; retailer_id: string }[] } };
  const out: ResultRow[] = rows<Raw>(page.data).map((r) => {
    const inv = Array.isArray(r.invoice_line.invoice) ? r.invoice_line.invoice[0] : r.invoice_line.invoice;
    return {
      invoiceLineId: r.invoice_line_id as string,
      ruleVersionId: r.rule_version_id as string | null,
      status: r.status as LineStatus,
      reason: r.reason as StoredResult["reason"],
      expectedPaise: Number(r.expected_paise),
      givenPaise: Number(r.given_paise),
      variancePaise: Number(r.variance_paise),
      claimablePaise: Number(r.claimable_paise),
      clause: r.clause as StoredResult["clause"],
      detail: r.detail as StoredResult["detail"],
      voucherNo: inv?.voucher_no ?? "",
      retailerId: inv?.retailer_id ?? "",
      brandId: r.invoice_line.brand_id,
    };
  });
  return { rows: out, total: typeof page.count === "number" ? page.count : out.length, counts };
}

export type Facet = { id: string; label: string };

// The brands and schemes a person can filter by, from stored records.
export async function loadFacets(db: Db): Promise<{ brands: Facet[]; schemes: Facet[] }> {
  const [brands, schemes] = await Promise.all([
    fetchAll<{ id: string; name: string }>((a, b) => db.from("brand").select("id, name").order("name").range(a, b)),
    fetchAll<{ id: string; scheme_code: string }>((a, b) => db.from("scheme").select("id, scheme_code").order("scheme_code").range(a, b)),
  ]);
  return {
    brands: brands.map((b) => ({ id: b.id, label: b.name })),
    schemes: schemes.filter((s) => !s.scheme_code.startsWith("UNREAD-")).map((s) => ({ id: s.id, label: s.scheme_code })),
  };
}
