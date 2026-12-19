import "server-only";
import { schemeRuleSchema, type ConfirmedRule, type InvoiceLine, type LineResult, type SchemeRule } from "@/engine";
import { chunks, fetchAll, rows } from "@/lib/data";
import type { userClient } from "@/lib/db";
import { mappedSkus, type MappingSet } from "@/intake/mapping";
import type { CatalogueSku, ResolvedLine } from "./analyse";
import type { ColumnMapping } from "./columns";

type Db = Awaited<ReturnType<typeof userClient>>;

export async function loadCatalogueSkus(db: Db): Promise<CatalogueSku[]> {
  const list = await fetchAll<{ id: string; code: string; name: string; brand_id: string }>((a, b) =>
    db.from("sku").select("id, code, name, brand_id").order("code").range(a, b),
  );
  return list.map((s) => ({ id: s.id, code: s.code, name: s.name, brandId: s.brand_id }));
}

export async function loadSavedMapping(db: Db, signature: string): Promise<ColumnMapping | null> {
  const { data } = await db.from("column_mapping").select("mapping").eq("layout_signature", signature).limit(1);
  return rows<{ mapping: ColumnMapping }>(data)[0]?.mapping ?? null;
}

export type ImportResult =
  | { ok: true; newVouchers: number; existingVouchers: number; newLines: number }
  | { ok: false; message: string };

const failed = (what: string): ImportResult => ({ ok: false, message: `Could not save ${what}. Nothing more was saved; importing the file again is safe.` });

// Saves a register's lines. A voucher number that is already in the data is left exactly as it
// is, so importing the same file twice, or an overlapping export, changes nothing.
export async function saveImport(
  db: Db,
  tenantId: string,
  input: { fileName: string; signature: string; mapping: ColumnMapping; lines: readonly ResolvedLine[] },
): Promise<ImportResult> {
  const byVoucher = Map.groupBy(input.lines, (l) => l.voucherNo);
  const numbers = [...byVoucher.keys()];

  const existing = new Set<string>();
  for (const part of chunks(numbers, 200)) {
    const { data, error } = await db.from("invoice").select("voucher_no").in("voucher_no", part);
    if (error) return failed("the invoices");
    for (const r of rows<{ voucher_no: string }>(data)) existing.add(r.voucher_no);
  }
  const fresh = numbers.filter((n) => !existing.has(n));
  if (fresh.length === 0) return { ok: true, newVouchers: 0, existingVouchers: existing.size, newLines: 0 };

  const layout = await db
    .from("column_mapping")
    .upsert({ tenant_id: tenantId, layout_signature: input.signature, mapping: input.mapping }, { onConflict: "tenant_id,layout_signature" })
    .select("id");
  const layoutId = rows<{ id: string }>(layout.data)[0]?.id;
  if (!layoutId) return failed("the column mapping");

  const retailerNames = [...new Set(fresh.map((n) => byVoucher.get(n)![0].retailerName))];
  const retailerId = new Map<string, string>();
  for (const part of chunks(retailerNames, 200)) {
    const saved = await db
      .from("retailer")
      .upsert(part.map((name) => ({ tenant_id: tenantId, name })), { onConflict: "tenant_id,name" })
      .select("id, name");
    for (const r of rows<{ id: string; name: string }>(saved.data)) retailerId.set(r.name, r.id);
  }
  if (retailerId.size !== retailerNames.length) return failed("the retailers");

  const freshLines = fresh.flatMap((n) => byVoucher.get(n)!);
  const batch = await db
    .from("import_batch")
    .insert({ tenant_id: tenantId, file_name: input.fileName.slice(0, 200), column_mapping_id: layoutId, line_count: freshLines.length })
    .select("id");
  const batchId = rows<{ id: string }>(batch.data)[0]?.id;
  if (!batchId) return failed("the import");

  const invoiceId = new Map<string, string>();
  for (const part of chunks(fresh, 500)) {
    const saved = await db
      .from("invoice")
      .insert(
        part.map((n) => {
          const first = byVoucher.get(n)![0];
          return { tenant_id: tenantId, voucher_no: n, invoice_date: first.date, retailer_id: retailerId.get(first.retailerName)!, import_batch_id: batchId };
        }),
      )
      .select("id, voucher_no");
    for (const r of rows<{ id: string; voucher_no: string }>(saved.data)) invoiceId.set(r.voucher_no, r.id);
  }
  if (invoiceId.size !== fresh.length) return failed("the invoices");

  for (const part of chunks(freshLines, 500)) {
    const saved = await db.from("invoice_line").insert(
      part.map((l) => ({
        tenant_id: tenantId,
        invoice_id: invoiceId.get(l.voucherNo)!,
        line_no: l.lineNo,
        sku_id: l.skuId,
        brand_id: l.brandId,
        quantity: l.quantity,
        free_quantity: l.freeQuantity,
        rate_paise: l.ratePaise,
        gross_paise: l.grossPaise,
        gst_paise: l.gstPaise,
        discount_given_paise: l.discountGivenPaise,
      })),
    );
    if (saved.error) return failed("the invoice lines");
  }
  return { ok: true, newVouchers: fresh.length, existingVouchers: existing.size, newLines: freshLines.length };
}

export type StoredLine = { id: string; line: InvoiceLine; retailerName: string };

type InvoiceRow = {
  voucher_no: string;
  invoice_date: string;
  retailer_id: string;
  invoice_line: {
    id: string;
    line_no: number;
    sku_id: string;
    brand_id: string;
    quantity: number;
    free_quantity: number;
    rate_paise: number;
    gross_paise: number;
    gst_paise: number;
    discount_given_paise: number;
  }[];
};

// Stored invoice lines, optionally from a date on, with the retailer's name.
export async function loadLines(db: Db, from?: string): Promise<StoredLine[]> {
  const [invoices, retailers] = await Promise.all([
    fetchAll<InvoiceRow>((a, b) => {
      let q = db
        .from("invoice")
        .select("voucher_no, invoice_date, retailer_id, invoice_line(id, line_no, sku_id, brand_id, quantity, free_quantity, rate_paise, gross_paise, gst_paise, discount_given_paise)");
      if (from) q = q.gte("invoice_date", from);
      return q.order("invoice_date").order("voucher_no").range(a, b);
    }, 500),
    fetchAll<{ id: string; name: string }>((a, b) => db.from("retailer").select("id, name").order("name").range(a, b)),
  ]);
  const name = new Map(retailers.map((r) => [r.id, r.name]));
  return invoices.flatMap((inv) =>
    inv.invoice_line.map((l) => ({
      id: l.id,
      retailerName: name.get(inv.retailer_id) ?? "Unknown retailer",
      line: {
        voucherNo: inv.voucher_no,
        lineNo: l.line_no,
        date: inv.invoice_date,
        retailerId: inv.retailer_id,
        skuId: l.sku_id,
        brandId: l.brand_id,
        quantity: l.quantity,
        freeQuantity: l.free_quantity,
        ratePaise: Number(l.rate_paise),
        grossPaise: Number(l.gross_paise),
        gstPaise: Number(l.gst_paise),
        discountGivenPaise: Number(l.discount_given_paise),
      },
    })),
  );
}

export type RuleInUse = ConfirmedRule & { schemeCode: string; version: number };

// The latest confirmed version of each scheme. An older version of the same scheme is not used,
// or every line it covers would look covered twice.
export async function loadConfirmedRules(db: Db): Promise<RuleInUse[]> {
  const [versions, schemes] = await Promise.all([
    fetchAll<{ id: string; scheme_id: string; version: number; rule: unknown; mapping: MappingSet | null }>((a, b) =>
      db.from("scheme_rule_version").select("id, scheme_id, version, rule, mapping").eq("status", "confirmed").order("created_at").range(a, b),
    ),
    fetchAll<{ id: string; scheme_code: string; brand_id: string }>((a, b) => db.from("scheme").select("id, scheme_code, brand_id").order("created_at").range(a, b)),
  ]);
  const scheme = new Map(schemes.map((s) => [s.id, s]));
  const latest = new Map<string, (typeof versions)[number]>();
  for (const v of versions) if (!latest.has(v.scheme_id) || latest.get(v.scheme_id)!.version < v.version) latest.set(v.scheme_id, v);

  return [...latest.values()].flatMap((v): RuleInUse[] => {
    const s = scheme.get(v.scheme_id);
    const rule = schemeRuleSchema.safeParse(v.rule);
    if (!s || !rule.success || !v.mapping) return [];
    return [{ versionId: v.id, brandId: s.brand_id, rule: rule.data, ...mappedSkus(v.mapping), schemeCode: s.scheme_code, version: v.version }];
  });
}

export async function saveEvaluation(
  db: Db,
  tenantId: string,
  stored: readonly StoredLine[],
  results: readonly LineResult[],
): Promise<{ ok: true; runId: string } | { ok: false }> {
  const idOf = new Map(stored.map((s) => [`${s.line.voucherNo}#${s.line.lineNo}`, s.id]));

  // The new run is saved first and the older ones removed only after every result is in, so a
  // failure part way never leaves the distributor without a check. Only the latest run is kept.
  const run = await db.from("evaluation_run").insert({ tenant_id: tenantId, line_count: results.length }).select("id");
  const runId = rows<{ id: string }>(run.data)[0]?.id;
  if (!runId) return { ok: false };

  const discard = async () => {
    await db.from("evaluation_run").delete().eq("id", runId);
  };
  for (const part of chunks(results, 500)) {
    const saved = await db.from("line_result").insert(
      part.map((r) => ({
        tenant_id: tenantId,
        run_id: runId,
        invoice_line_id: idOf.get(r.lineKey)!,
        rule_version_id: r.ruleVersionId,
        status: r.status,
        reason: r.reason,
        expected_paise: r.expectedPaise,
        given_paise: r.givenPaise,
        variance_paise: r.variancePaise,
        claimable_paise: r.claimablePaise,
        clause: r.clause,
        detail: r.detail ?? null,
      })),
    );
    if (saved.error) {
      await discard();
      return { ok: false };
    }
  }
  const pruned = await db.from("evaluation_run").delete().eq("tenant_id", tenantId).neq("id", runId);
  if (pruned.error) return { ok: false };
  return { ok: true, runId };
}

export type StoredResult = {
  invoiceLineId: string;
  ruleVersionId: string | null;
  status: LineResult["status"];
  reason: LineResult["reason"];
  expectedPaise: number;
  givenPaise: number;
  variancePaise: number;
  claimablePaise: number;
  clause: LineResult["clause"];
  detail: LineResult["detail"] | null;
};

export async function loadLatestRun(db: Db): Promise<{ id: string; createdAt: string; lineCount: number } | null> {
  const { data } = await db.from("evaluation_run").select("id, created_at, line_count").order("created_at", { ascending: false }).limit(1);
  const r = rows<{ id: string; created_at: string; line_count: number }>(data)[0];
  return r ? { id: r.id, createdAt: r.created_at, lineCount: r.line_count } : null;
}

export async function loadResults(db: Db, runId: string): Promise<StoredResult[]> {
  const list = await fetchAll<{
    invoice_line_id: string;
    rule_version_id: string | null;
    status: StoredResult["status"];
    reason: StoredResult["reason"];
    expected_paise: number;
    given_paise: number;
    variance_paise: number;
    claimable_paise: number;
    clause: StoredResult["clause"];
    detail: StoredResult["detail"];
  }>((a, b) =>
    db
      .from("line_result")
      .select("invoice_line_id, rule_version_id, status, reason, expected_paise, given_paise, variance_paise, claimable_paise, clause, detail")
      .eq("run_id", runId)
      .order("invoice_line_id")
      .range(a, b),
  );
  return list.map((r) => ({
    invoiceLineId: r.invoice_line_id,
    ruleVersionId: r.rule_version_id,
    status: r.status,
    reason: r.reason,
    expectedPaise: Number(r.expected_paise),
    givenPaise: Number(r.given_paise),
    variancePaise: Number(r.variance_paise),
    claimablePaise: Number(r.claimable_paise),
    clause: r.clause,
    detail: r.detail,
  }));
}

type LineWithInvoice = Omit<InvoiceRow["invoice_line"][number], never> & {
  invoice: { voucher_no: string; invoice_date: string; retailer_id: string } | { voucher_no: string; invoice_date: string; retailer_id: string }[] | null;
};

export async function loadLinesByIds(db: Db, ids: readonly string[]): Promise<StoredLine[]> {
  if (ids.length === 0) return [];
  const retailers = await fetchAll<{ id: string; name: string }>((a, b) => db.from("retailer").select("id, name").order("name").range(a, b));
  const name = new Map(retailers.map((r) => [r.id, r.name]));
  const out: StoredLine[] = [];
  // PostgREST encodes filters in the URL. A 100-UUID list can exceed the hosted gateway limit.
  for (const part of chunks(ids, 25)) {
    const { data, error } = await db
      .from("invoice_line")
      .select("id, line_no, sku_id, brand_id, quantity, free_quantity, rate_paise, gross_paise, gst_paise, discount_given_paise, invoice(voucher_no, invoice_date, retailer_id)")
      .in("id", part);
    if (error) throw new Error("Could not load invoice evidence", { cause: error });
    for (const l of rows<LineWithInvoice>(data)) {
      const inv = Array.isArray(l.invoice) ? l.invoice[0] : l.invoice;
      if (!inv) continue;
      out.push({
        id: l.id,
        retailerName: name.get(inv.retailer_id) ?? "Unknown retailer",
        line: {
          voucherNo: inv.voucher_no,
          lineNo: l.line_no,
          date: inv.invoice_date,
          retailerId: inv.retailer_id,
          skuId: l.sku_id,
          brandId: l.brand_id,
          quantity: l.quantity,
          freeQuantity: l.free_quantity,
          ratePaise: Number(l.rate_paise),
          grossPaise: Number(l.gross_paise),
          gstPaise: Number(l.gst_paise),
          discountGivenPaise: Number(l.discount_given_paise),
        },
      });
    }
  }
  return out;
}

export async function countResults(db: Db, runId: string): Promise<Map<string, number>> {
  const list = await fetchAll<{ status: string }>((a, b) => db.from("line_result").select("status").eq("run_id", runId).order("id").range(a, b));
  const counts = new Map<string, number>();
  for (const r of list) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
  return counts;
}

export async function loadResultPage(
  db: Db,
  runId: string,
  statuses: readonly string[],
  offset: number,
  limit: number,
): Promise<StoredResult[]> {
  const { data } = await db
    .from("line_result")
    .select("invoice_line_id, rule_version_id, status, reason, expected_paise, given_paise, variance_paise, claimable_paise, clause, detail")
    .eq("run_id", runId)
    .in("status", [...statuses])
    .order("variance_paise", { ascending: false })
    .order("invoice_line_id")
    .range(offset, offset + limit - 1);
  return rows<Record<string, unknown>>(data).map((r) => ({
    invoiceLineId: r.invoice_line_id as string,
    ruleVersionId: r.rule_version_id as string | null,
    status: r.status as StoredResult["status"],
    reason: r.reason as StoredResult["reason"],
    expectedPaise: Number(r.expected_paise),
    givenPaise: Number(r.given_paise),
    variancePaise: Number(r.variance_paise),
    claimablePaise: Number(r.claimable_paise),
    clause: r.clause as StoredResult["clause"],
    detail: r.detail as StoredResult["detail"],
  }));
}

export type RuleVersionRef = { id: string; schemeCode: string; version: number; brandId: string; rule: SchemeRule };

// A confirmed rule version by id, newer or older. A result and a claim each name the version they
// were made under, and that version is shown with them even after the scheme has been revised.
export async function loadRuleVersion(db: Db, id: string): Promise<RuleVersionRef | null> {
  const { data } = await db.from("scheme_rule_version").select("id, scheme_id, version, rule").eq("id", id).eq("status", "confirmed").limit(1);
  const v = rows<{ id: string; scheme_id: string; version: number; rule: unknown }>(data)[0];
  if (!v) return null;
  const parsed = schemeRuleSchema.safeParse(v.rule);
  if (!parsed.success) return null;
  const scheme = rows<{ scheme_code: string; brand_id: string }>((await db.from("scheme").select("scheme_code, brand_id").eq("id", v.scheme_id).limit(1)).data)[0];
  if (!scheme) return null;
  return { id: v.id, schemeCode: scheme.scheme_code, version: v.version, brandId: scheme.brand_id, rule: parsed.data };
}

export async function loadResultFor(db: Db, runId: string, invoiceLineId: string): Promise<StoredResult | null> {
  const { data } = await db
    .from("line_result")
    .select("invoice_line_id, rule_version_id, status, reason, expected_paise, given_paise, variance_paise, claimable_paise, clause, detail")
    .eq("run_id", runId)
    .eq("invoice_line_id", invoiceLineId)
    .limit(1);
  const r = rows<Record<string, unknown>>(data)[0];
  if (!r) return null;
  return {
    invoiceLineId: r.invoice_line_id as string,
    ruleVersionId: r.rule_version_id as string | null,
    status: r.status as StoredResult["status"],
    reason: r.reason as StoredResult["reason"],
    expectedPaise: Number(r.expected_paise),
    givenPaise: Number(r.given_paise),
    variancePaise: Number(r.variance_paise),
    claimablePaise: Number(r.claimable_paise),
    clause: r.clause as StoredResult["clause"],
    detail: r.detail as StoredResult["detail"],
  };
}
