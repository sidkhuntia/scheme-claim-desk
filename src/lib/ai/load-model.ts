import type { LanguageModel } from "ai";
import { AiFailure } from "./guards";
import { resolveModelId, type ModelRole } from "./models";

// Tests pass a mock model. Otherwise the Bedrock provider is loaded on first use, and only when
// a region and a model id are configured: with either missing nothing is sent anywhere.
export async function loadModel(role: ModelRole, injected?: LanguageModel): Promise<LanguageModel> {
  if (injected) return injected;
  if (!process.env.BEDROCK_REGION || !resolveModelId(role)) throw new AiFailure("model_failed");
  return (await import("./bedrock")).modelFor(role);
}
