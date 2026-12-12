"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { FIELD_KEYS } from "@/intake/fields";
import { applyEdit, type Edit } from "@/intake/state";
import {
  confirmVersion,
  loadCatalogue,
  loadVersion,
  markUnsupported,
  saveState,
  startNextVersion,
  type VersionView,
} from "@/intake/store";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";

export type EditState = { error?: string } | null;

const fieldKey = z.enum(FIELD_KEYS);
const list = z.enum(["covered", "excluded", "free"]);

const editSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("set"), key: fieldKey, raw: z.string().max(4000) }),
  z.object({ kind: z.literal("tick"), key: fieldKey }),
  z.object({ kind: z.literal("clear"), key: fieldKey }),
  z.object({ kind: z.literal("type"), type: z.enum(["slab_monthly_value", "free_goods", "flat_percent", "unsupported"]) }),
  z.object({ kind: z.literal("map"), list, wording: z.string().max(200), skuIds: z.array(z.string().uuid()).max(500) }),
]);

async function openDraft(id: string): Promise<{ view: VersionView; db: Awaited<ReturnType<typeof userClient>> } | null> {
  await requireTenant();
  const db = await userClient();
  const view = await loadVersion(db, id);
  return view && view.status === "draft" ? { view, db } : null;
}

export async function editVersion(id: string, _prev: EditState, formData: FormData): Promise<EditState> {
  const edit = editSchema.safeParse({
    kind: formData.get("kind"),
    key: formData.get("key") ?? undefined,
    raw: formData.get("raw") ?? undefined,
    type: formData.get("type") ?? undefined,
    list: formData.get("list") ?? undefined,
    wording: formData.get("wording") ?? undefined,
    skuIds: formData.getAll("skuIds"),
  });
  if (!edit.success) return { error: "That change could not be read." };

  const open = await openDraft(id);
  if (!open) return { error: "This version can no longer be edited." };
  const { view, db } = open;

  const ctx = { catalogue: await loadCatalogue(db, view.brand.id), brandName: view.brand.name };
  const applied = applyEdit(view.state, edit.data as Edit, ctx);
  if (!applied.ok) return { error: applied.message };
  if (!(await saveState(db, id, applied.state))) return { error: "Could not save. Reload and try again." };

  revalidatePath(`/schemes/${id}`);
  return null;
}

export async function confirmRule(id: string): Promise<EditState> {
  const open = await openDraft(id);
  if (!open) return { error: "This version can no longer be edited." };
  const { user, tenant } = await requireTenant();
  const done = await confirmVersion(open.db, open.view, open.view.state, user.id, tenant.id);
  if (!done.ok) return { error: done.message };
  revalidatePath("/schemes");
  redirect("/schemes?confirmed=1");
}

export async function saveAsUnsupported(id: string): Promise<EditState> {
  const open = await openDraft(id);
  if (!open) return { error: "This version can no longer be edited." };
  if (!(await markUnsupported(open.db, id))) return { error: "Could not save. Reload and try again." };
  revalidatePath("/schemes");
  redirect("/schemes");
}

export async function editAsNewVersion(id: string) {
  const { tenant } = await requireTenant();
  const db = await userClient();
  const view = await loadVersion(db, id);
  if (!view || view.status !== "confirmed") redirect("/schemes");
  const next = await startNextVersion(db, view, tenant.id);
  redirect(next ? `/schemes/${next}` : `/schemes/${id}`);
}
