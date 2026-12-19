"use server";

import { revalidatePath } from "next/cache";
import { buildDraftClaims, loadClaim, markDisputed, markFiled, previewDraftClaims, recordPayment, type BuildSummary, type ClaimPreview } from "@/claims/store";
import { userClient } from "@/lib/db";
import { rupeesToPaise } from "@/lib/rupees";
import { requireTenant } from "@/lib/tenancy";
import { evaluationFreshness, staleSentence } from "@/workspace/freshness";
import { loadWorkspaceState } from "@/workspace/facts";

export type BuildState = { error?: string; built?: BuildSummary } | null;
export type PreviewState = { error?: string; preview?: ClaimPreview; stale?: string | null } | null;
export type ClaimState = { error?: string } | null;

// What building would make, plus a warning when the check it rests on is out of date. Nothing is written.
export async function previewClaimsAction(): Promise<PreviewState> {
  await requireTenant();
  const db = await userClient();
  const res = await previewDraftClaims(db);
  if (!res.ok) return { error: res.message };
  const state = await loadWorkspaceState(db);
  return { preview: res.preview, stale: staleSentence(evaluationFreshness(state.freshnessFacts)) };
}

export async function buildClaimsAction(): Promise<BuildState> {
  const { tenant } = await requireTenant();
  const res = await buildDraftClaims(await userClient(), tenant.id);
  if (!res.ok) return { error: res.message };
  revalidatePath("/claims");
  revalidatePath("/dashboard");
  return { built: res.summary };
}

function refresh(id: string) {
  revalidatePath("/claims");
  revalidatePath(`/claims/${id}`);
  revalidatePath("/dashboard");
}

export async function fileClaim(id: string): Promise<ClaimState> {
  await requireTenant();
  if (!(await markFiled(await userClient(), id))) return { error: "Only a draft claim can be marked as filed." };
  refresh(id);
  return null;
}

export async function payClaim(id: string, _prev: ClaimState, formData: FormData): Promise<ClaimState> {
  await requireTenant();
  const db = await userClient();
  const claim = await loadClaim(db, id);
  if (!claim) return { error: "That claim was not found." };
  if (claim.status === "draft") return { error: "File the claim before recording a payment." };
  const paid = rupeesToPaise(String(formData.get("paid") ?? ""));
  if (paid === null || paid < 0) return { error: "Enter the amount the brand paid in rupees, for example 48,250." };
  if (!(await recordPayment(db, claim, paid))) return { error: "Could not save the payment. Try again." };
  refresh(id);
  return null;
}

export async function disputeClaim(id: string): Promise<ClaimState> {
  await requireTenant();
  const db = await userClient();
  const claim = await loadClaim(db, id);
  if (!claim || !(await markDisputed(db, claim))) return { error: "Only a filed claim can be marked as disputed." };
  refresh(id);
  return null;
}
