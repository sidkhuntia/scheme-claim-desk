"use server";

import { revalidatePath } from "next/cache";
import { analyse, type Analysis } from "@/imports/analyse";
import type { ColumnMapping } from "@/imports/columns";
import { chosenMapping, readRegisterFile } from "@/imports/form";
import { saveImport, loadCatalogueSkus, loadSavedMapping } from "@/imports/store";
import { suggestColumnsWithModel } from "@/imports/suggest";
import { summarise, type Summary } from "@/imports/summary";
import { logAiCall } from "@/lib/ai/log";
import { consumeAiRun } from "@/lib/ai/quota";
import { messageFor } from "@/lib/ai/guards";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";

export type RegisterState = {
  error?: string;
  notice?: string;
  summary?: Summary;
  imported?: { newVouchers: number; existingVouchers: number; newLines: number };
  // changes when the mapping on screen should be replaced by the one in `summary`
  version?: number;
} | null;

export async function registerAction(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const { user, tenant } = await requireTenant();
  const db = await userClient();
  const intent = formData.get("intent");
  const read = await readRegisterFile(formData);
  if (typeof read === "string") return { error: read };

  const catalogue = await loadCatalogueSkus(db);
  if (catalogue.length === 0) return { error: "Import your item master on the Catalogue page first, so the stock items can be matched." };

  let chosen = chosenMapping(formData);
  const saved = new Map<string, ColumnMapping>();
  const withSaved = async (): Promise<Analysis> => {
    const first = await analyse({ ...read, catalogue, chosen });
    if (!first.ok) return first;
    if (!chosen) {
      const mapping = await loadSavedMapping(db, first.signature);
      if (mapping) saved.set(first.signature, mapping);
    }
    return analyse({ ...read, catalogue, chosen, saved: (s) => saved.get(s) ?? null });
  };

  let analysis = await withSaved();
  if (!analysis.ok) return { error: analysis.message };

  let notice: string | undefined;
  let version = Number(formData.get("version") ?? 0);
  if (intent === "suggest") {
    const quota = await consumeAiRun(user.id);
    if (!quota.ok) {
      notice = quota.reason === "unavailable" ? messageFor("model_failed") : messageFor("limit_reached");
      await logAiCall(tenant.id, user.id, "column_mapping", quota.reason === "unavailable" ? "error" : "over_quota");
    } else {
      const res = await suggestColumnsWithModel(analysis.rows, analysis.headerIndex);
      await logAiCall(tenant.id, user.id, "column_mapping", res.ok ? "ok" : res.error.code === "invalid_output" ? "invalid_output" : "error");
      if (res.ok) {
        chosen = res.data;
        analysis = await withSaved();
        if (!analysis.ok) return { error: analysis.message };
        version++;
        notice = "The AI suggested these columns. Check them against the preview before importing.";
      } else notice = res.error.message;
    }
  }

  const summary = summarise(read.fileName, analysis);
  if (intent !== "import") return { summary, notice, version };

  if (!analysis.ready) return { summary, error: "Fix what is listed below before importing.", version };
  const done = await saveImport(db, tenant.id, {
    fileName: read.fileName,
    signature: analysis.signature,
    mapping: analysis.mapping,
    lines: analysis.lines,
  });
  if (!done.ok) return { summary, error: done.message, version };
  revalidatePath("/invoices");
  revalidatePath("/results");
  return { summary, imported: done, version };
}
