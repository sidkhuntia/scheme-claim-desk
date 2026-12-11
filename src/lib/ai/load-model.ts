import type { LanguageModel } from "ai";
import { AiFailure } from "./guards";
import type { ModelRole } from "./models";

// Tests pass a mock model. Otherwise the OpenRouter provider is loaded on first use, and only when
// an API key is configured: with none nothing is sent anywhere.
export async function loadModel(role: ModelRole, injected?: LanguageModel): Promise<LanguageModel> {
  if (injected) return injected;
  if (!process.env.OPENROUTER_API_KEY?.trim()) throw new AiFailure("model_failed");
  return (await import("./openrouter")).modelFor(role);
}
