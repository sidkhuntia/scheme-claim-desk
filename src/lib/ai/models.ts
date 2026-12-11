export type ModelRole = "circular" | "mapping";

// Picked from the Artificial Analysis leaderboard: cheap, takes images, structured output, and
// no endpoint errors. Code checks every answer, so a small model is enough. Override with
// OPENROUTER_MODEL_ID, or per role with the variables below.
export const DEFAULT_MODEL_ID = "deepseek/deepseek-v4.1-flash-1017";

export type ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high";

export const MODELS: Record<ModelRole, { env: string; use: string; effort: ReasoningEffort }> = {
  circular: {
    env: "OPENROUTER_CIRCULAR_MODEL_ID",
    use: "Read a scheme circular (text, or a picture of one) into a rule draft with a quote for every field.",
    effort: "medium",
  },
  mapping: {
    env: "OPENROUTER_MAPPING_MODEL_ID",
    use: "Suggest which columns of a sales register hold which fields. Code checks every suggestion.",
    effort: "low",
  },
};

export function resolveModelId(role: ModelRole, env: NodeJS.ProcessEnv = process.env): string {
  return env[MODELS[role].env]?.trim() || env.OPENROUTER_MODEL_ID?.trim() || DEFAULT_MODEL_ID;
}
