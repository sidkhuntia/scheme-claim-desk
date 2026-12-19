"use server";

import { revalidatePath } from "next/cache";
import { analyse } from "@/imports/analyse";
import type { ColumnMapping } from "@/imports/columns";
import { chosenMapping, readRegisterFile } from "@/imports/form";
import { loadCatalogueSkus, loadConfirmedRules, loadLines, loadSavedMapping, saveImport } from "@/imports/store";
import { summarise, type Summary } from "@/imports/summary";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
import { checkToday, type DailyCheck } from "@/results/daily";

export type DailyState = {
  error?: string;
  summary?: Summary;
  check?: DailyCheck;
  saved?: { newVouchers: number; existingVouchers: number; newLines: number };
} | null;

const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`;

export async function dailyAction(_prev: DailyState, formData: FormData): Promise<DailyState> {
  const { tenant } = await requireTenant();
  const db = await userClient();
  const read = await readRegisterFile(formData);
  if (typeof read === "string") return { error: read };

  const catalogue = await loadCatalogueSkus(db);
  if (catalogue.length === 0) return { error: "Import your item master on the Catalogue page first." };

  const chosen = chosenMapping(formData);
  const probe = await analyse({ ...read, catalogue, chosen });
  if (!probe.ok) return { error: probe.message };
  const saved: ColumnMapping | null = chosen ? null : await loadSavedMapping(db, probe.signature);
  const analysis = await analyse({ ...read, catalogue, chosen, saved: () => saved });
  if (!analysis.ok) return { error: analysis.message };

  const summary = summarise(read.fileName, analysis);
  if (!analysis.ready) return { summary, error: "Fix what is listed below to check these invoices." };

  const rules = await loadConfirmedRules(db);
  if (rules.length === 0) return { summary, error: "There are no confirmed schemes yet. Confirm a scheme on the Schemes page first." };

  const earliest = analysis.lines.map((l) => l.date).sort()[0];
  const [stored, retailers] = await Promise.all([loadLines(db, firstOfMonth(earliest)), db.from("retailer").select("id, name")]);
  const retailerIds = new Map(((retailers.data as { id: string; name: string }[] | null) ?? []).map((r) => [r.name, r.id]));
  const itemName = new Map(catalogue.map((c) => [c.id, c.name]));
  const check = checkToday(analysis.lines, stored, retailerIds, rules, (id) => itemName.get(id) ?? "Item");

  if (formData.get("intent") !== "save") return { summary, check };
  // Saving writes to the sales register, so it needs the person's explicit confirmation.
  if (formData.get("confirm") !== "yes") return { summary, check, error: "Confirm before saving these invoices." };

  const done = await saveImport(db, tenant.id, { fileName: read.fileName, signature: analysis.signature, mapping: analysis.mapping, lines: analysis.lines });
  if (!done.ok) return { summary, check, error: done.message };
  revalidatePath("/invoices");
  return { summary, check, saved: done };
}
