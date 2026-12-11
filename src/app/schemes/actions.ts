"use server";

import { redirect } from "next/navigation";
import { adminClient, userClient } from "@/lib/db";
import { resolveModelId } from "@/lib/ai/models";
import { consumeAiRun } from "@/lib/ai/quota";
import type { AiError } from "@/lib/ai/result";
import { requireTenant } from "@/lib/tenancy";
import { buildObjectKey } from "@/lib/storage/keys";
import { createStorage } from "@/lib/storage/s3";
import type { Draft } from "@/intake/draft";
import { readCircular, readCircularFile } from "@/intake/extract";
import type { MappingSet } from "@/intake/mapping";
import { saveCircularDraft, listBrands, loadCatalogue, rememberedMapping } from "@/intake/store";
import { startState } from "@/intake/state";
import type { FieldKey } from "@/intake/fields";

export type UploadState = { error?: string } | null;

const blankDraft = (): Draft => ({ type: "unsupported", fields: {}, transcript: null });

type Outcome = "ok" | "invalid_output" | "over_quota" | "error";
const outcomeOf = (code: AiError): Outcome =>
  code === "invalid_output" ? "invalid_output" : code === "limit_reached" ? "over_quota" : "error";

async function logCall(tenantId: string, userId: string, outcome: Outcome, usage = { inputTokens: 0, outputTokens: 0 }) {
  await adminClient().from("ai_call").insert({
    tenant_id: tenantId,
    user_id: userId,
    task: "circular_extraction",
    model_id: resolveModelId("circular") ?? "not configured",
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    outcome,
  });
}

async function archive(tenantId: string, circularId: string, file: { contentType: string; bytes: Uint8Array }) {
  if (!process.env.BUCKET_NAME) return null;
  const key = buildObjectKey({ ownerId: tenantId, caseId: "circular", documentId: circularId });
  return (await createStorage().putObject(key, file.contentType, file.bytes)) ? key : null;
}

// Wordings a person mapped by hand on an earlier circular of this brand start out mapped.
async function remembered(db: Awaited<ReturnType<typeof userClient>>, brandId: string, draft: Draft): Promise<MappingSet | undefined> {
  const list = (key: FieldKey) => ((draft.fields[key]?.value as string[] | undefined) ?? []);
  const wordings = [...list("coveredSkus"), ...list("excludedSkus")];
  const memory = await rememberedMapping(db, brandId, wordings);
  if (memory.size === 0) return undefined;
  const of = (names: string[]) =>
    names.filter((w) => memory.has(w)).map((w) => ({ wording: w, skuIds: memory.get(w)!, via: "user" as const }));
  return { covered: of(list("coveredSkus")), excluded: of(list("excludedSkus")), free: null };
}

export async function uploadCircular(_prev: UploadState, formData: FormData): Promise<UploadState> {
  const { user, tenant } = await requireTenant();
  const db = await userClient();

  const brand = (await listBrands(db)).find((b) => b.id === formData.get("brandId"));
  if (!brand) return { error: "Choose a brand. Import your item master first if the list is empty." };
  const upload = formData.get("file");
  if (!(upload instanceof File)) return { error: "Choose a circular to upload." };

  const checked = await readCircularFile({ bytes: new Uint8Array(await upload.arrayBuffer()), contentType: upload.type });
  if (!checked.ok) return { error: checked.error.message };

  const catalogue = await loadCatalogue(db, brand.id);
  if (catalogue.length === 0) return { error: `${brand.name} has no items in your catalogue yet.` };
  const ctx = { catalogue, brandName: brand.name };

  const circularId = crypto.randomUUID();
  const s3Key = await archive(tenant.id, circularId, checked.data);

  let notice: AiError | null = null;
  let draft = blankDraft();
  let document = checked.data.document;

  const quota = await consumeAiRun(user.id);
  if (!quota.ok) {
    notice = quota.reason === "unavailable" ? "model_failed" : "limit_reached";
    await logCall(tenant.id, user.id, notice === "limit_reached" ? "over_quota" : "error");
  } else {
    const read = await readCircular(checked.data);
    if (read.ok) {
      draft = read.data.draft;
      document = read.data.document;
      await logCall(tenant.id, user.id, "ok", read.data.usage);
    } else {
      notice = read.error.code;
      await logCall(tenant.id, user.id, outcomeOf(read.error.code));
    }
  }

  // An image has no text layer: the model's transcript stands in for it on the rule card.
  if (!document.hasTextLayer && draft.transcript) document = { ...document, pages: [{ page: 1, text: draft.transcript }] };

  const state = startState(draft, ctx, await remembered(db, brand.id, draft));
  const versionId = await saveCircularDraft(
    db,
    { tenantId: tenant.id, brandId: brand.id, fileName: upload.name.slice(0, 200), contentType: checked.data.contentType, s3Key, document, state },
    circularId,
  );
  if (!versionId) return { error: "Could not save the circular. Try again." };
  redirect(notice ? `/schemes/${versionId}?ai=${notice}` : `/schemes/${versionId}`);
}
