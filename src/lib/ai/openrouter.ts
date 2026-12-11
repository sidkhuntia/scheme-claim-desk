import "server-only";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";
import { AiFailure } from "./guards";
import { MODELS, resolveModelId, type ModelRole, type ReasoningEffort } from "./models";

const EFFORTS = new Set<string>(["none", "minimal", "low", "medium", "high"]);

// OPENROUTER_REASONING_EFFORT overrides the per-role default, for trying a model out.
function effortFor(role: ModelRole): ReasoningEffort {
  const set = process.env.OPENROUTER_REASONING_EFFORT?.trim();
  return set && EFFORTS.has(set) ? (set as ReasoningEffort) : MODELS[role].effort;
}

let provider: ReturnType<typeof createOpenRouter> | undefined;

function openrouter() {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new AiFailure("model_failed");
  provider ??= createOpenRouter({ apiKey });
  return provider;
}

// Throws AiFailure("model_failed") when there is no API key, so nothing is ever sent without one.
// withGuards turns that into an AiResult.
//
// Routing: left to itself OpenRouter picks the cheapest provider, and for this model that gave
// different readings of the same circular. DeepInfra and River reported a prompt a quarter of the
// size and answered "other scheme" with every field empty (four times in four on the ghee circular),
// while Morph, Fireworks, Sail Research and Relace read it correctly. So the known-good providers go
// first and the two bad ones are skipped. Change them with OPENROUTER_PROVIDER_ORDER (comma
// separated slugs) after `pnpm ai-check` shows another provider reads the samples better.
// Only providers that honour structured output and do not keep or train on prompts are used,
// since circulars are a distributor's business documents. With none left the call fails and the
// app falls back to the manual form.
const list = (v: string | undefined, fallback: string[]) =>
  v?.trim() ? v.split(",").map((x) => x.trim()).filter(Boolean) : fallback;

export function modelFor(role: ModelRole): LanguageModel {
  return openrouter().chat(resolveModelId(role), {
    provider: {
      order: list(process.env.OPENROUTER_PROVIDER_ORDER, ["morph", "fireworks"]),
      ignore: ["deepinfra", "river"],
      require_parameters: true,
      data_collection: "deny",
    },
    reasoning: { effort: effortFor(role) },
  });
}
