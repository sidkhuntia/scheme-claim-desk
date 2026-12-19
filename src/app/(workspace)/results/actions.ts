"use server";

import { revalidatePath } from "next/cache";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
import { runEvaluation } from "@/results/run";

export type RunState = { error?: string; done?: { lines: number; rules: number } } | null;

export async function runCheck(): Promise<RunState> {
  const { tenant } = await requireTenant();
  const res = await runEvaluation(await userClient(), tenant.id);
  if (!res.ok) return { error: res.message };
  revalidatePath("/results");
  revalidatePath("/dashboard");
  revalidatePath("/claims");
  return { done: { lines: res.run.lines, rules: res.run.rules } };
}
