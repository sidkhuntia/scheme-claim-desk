export type ModelRole = "circular" | "mapping";

// Model ids are not hardcoded: they differ by region and change. Each role reads its own variable,
// then BEDROCK_MODEL_ID. With neither set, or without BEDROCK_REGION, no call is made and the step
// fails closed into the manual form.
export const MODELS: Record<ModelRole, { env: string; use: string }> = {
  circular: {
    env: "BEDROCK_CIRCULAR_MODEL_ID",
    use: "Read a scheme circular (text, or a picture of one) into a rule draft with a quote for every field.",
  },
  mapping: {
    env: "BEDROCK_MAPPING_MODEL_ID",
    use: "Suggest which catalogue SKUs a circular's product wording means. Code checks every suggestion.",
  },
};

export function resolveModelId(role: ModelRole, env: NodeJS.ProcessEnv = process.env): string | null {
  return env[MODELS[role].env]?.trim() || env.BEDROCK_MODEL_ID?.trim() || null;
}
