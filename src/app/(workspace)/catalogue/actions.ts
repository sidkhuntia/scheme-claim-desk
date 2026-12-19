"use server";

import { revalidatePath } from "next/cache";
import { parseItemMaster, type RowError } from "@/catalogue/parse";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";

export type ItemPreview = { itemCount: number; brandCount: number; brands: string[]; sample: { code: string; name: string; brand: string; mrpPaise: number }[] };
export type ImportState = { imported?: number; errors?: RowError[]; message?: string; preview?: ItemPreview } | null;

const MAX_BYTES = 2 * 1024 * 1024;
const BATCH = 200;

export async function importItemMaster(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const { tenant } = await requireTenant();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { message: "Choose a CSV file." };
  if (file.size > MAX_BYTES) return { message: "That file is larger than 2 MB." };

  const { items, errors } = parseItemMaster(await file.text());
  if (items.length === 0) return { errors, message: "No items could be read from that file." };

  // Checking reads the file and reports what an import would do. It writes nothing.
  if (formData.get("intent") === "check") {
    const brands = [...new Set(items.map((i) => i.brand))];
    return {
      errors,
      preview: {
        itemCount: items.length,
        brandCount: brands.length,
        brands: brands.slice(0, 8),
        sample: items.slice(0, 5).map((i) => ({ code: i.code, name: i.name, brand: i.brand, mrpPaise: i.mrpPaise })),
      },
    };
  }

  const db = await userClient();
  const brandNames = [...new Set(items.map((i) => i.brand))];
  const brands = await db
    .from("brand")
    .upsert(brandNames.map((name) => ({ tenant_id: tenant.id, name })), { onConflict: "tenant_id,name" })
    .select("id, name");
  const brandId = new Map((brands.data as { id: string; name: string }[] | null)?.map((b) => [b.name, b.id]));
  if (brands.error || brandId.size !== brandNames.length) return { message: "Could not save the brands. Try again." };

  const records = items.map((i) => ({
    tenant_id: tenant.id,
    brand_id: brandId.get(i.brand)!,
    code: i.code,
    name: i.name,
    pack_size: i.packSize,
    unit: i.unit,
    mrp_paise: i.mrpPaise,
  }));
  for (let at = 0; at < records.length; at += BATCH) {
    const saved = await db.from("sku").upsert(records.slice(at, at + BATCH), { onConflict: "tenant_id,code" });
    if (saved.error) return { message: "Could not save the items. Try again." };
  }

  revalidatePath("/catalogue");
  return { imported: items.length, errors };
}
