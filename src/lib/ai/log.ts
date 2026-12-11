import "server-only";
import { adminClient } from "@/lib/admin";
import { resolveModelId, type ModelRole } from "./models";

export type AiTask = "circular_extraction" | "sku_mapping" | "column_mapping" | "credit_note" | "dispute_draft";
export type AiOutcome = "ok" | "invalid_output" | "over_quota" | "error";

const ROLE: Record<AiTask, ModelRole> = {
  circular_extraction: "circular",
  sku_mapping: "mapping",
  column_mapping: "mapping",
  credit_note: "mapping",
  dispute_draft: "mapping",
};

// One row per model call, with its tokens, so the real cost can be reported. Written by the server.
export async function logAiCall(
  tenantId: string,
  userId: string,
  task: AiTask,
  outcome: AiOutcome,
  usage = { inputTokens: 0, outputTokens: 0 },
) {
  await adminClient().from("ai_call").insert({
    tenant_id: tenantId,
    user_id: userId,
    task,
    model_id: resolveModelId(ROLE[task]),
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    outcome,
  });
}
