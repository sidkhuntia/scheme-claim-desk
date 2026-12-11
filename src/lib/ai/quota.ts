import "server-only";
import { adminClient } from "@/lib/admin";

export type QuotaResult = { ok: true } | { ok: false; reason: "user_limit" | "global_limit" | "unavailable" };

const intFromEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
};

// Cost control, not product design: low defaults, raised by environment variable.
export const userDailyLimit = () => intFromEnv("AI_USER_DAILY_LIMIT", 15);
export const globalDailyLimit = () => intFromEnv("AI_GLOBAL_DAILY_LIMIT", 150);

export function interpretQuota(data: unknown): QuotaResult {
  if (data === "ok") return { ok: true };
  if (data === "user_limit" || data === "global_limit") return { ok: false, reason: data };
  return { ok: false, reason: "unavailable" };
}

// Call before every Bedrock call with the signed-in user's id, never an id from the request.
// An error counts as no run: the AI steps fail closed. Not a server action.
export async function consumeAiRun(userId: string): Promise<QuotaResult> {
  const { data, error } = await adminClient().rpc("consume_ai_run", {
    p_user: userId,
    p_user_limit: userDailyLimit(),
    p_global_limit: globalDailyLimit(),
  });
  return error ? { ok: false, reason: "unavailable" } : interpretQuota(data);
}
