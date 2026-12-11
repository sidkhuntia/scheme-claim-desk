import "server-only";
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import type { LanguageModel } from "ai";
import { AiFailure } from "./guards";
import { MODELS, resolveModelId, type ModelRole } from "./models";

export { MODELS, resolveModelId, type ModelRole };

let provider: ReturnType<typeof createAmazonBedrock> | undefined;

// No API key: credentials come from the app's IAM role (or your SSO profile locally). The default
// `bedrock` export would read AWS_REGION instead of BEDROCK_REGION, so the provider is built here.
function bedrock() {
  const region = process.env.BEDROCK_REGION;
  if (!region) throw new AiFailure("model_failed");
  provider ??= createAmazonBedrock({ region, credentialProvider: fromNodeProviderChain() });
  return provider;
}

// Throws AiFailure("model_failed") when the region or the role's model id is not configured, so
// nothing is ever sent to a model nobody chose. withGuards turns that into an AiResult.
export function modelFor(role: ModelRole): LanguageModel {
  const id = resolveModelId(role);
  if (!id) throw new AiFailure("model_failed");
  return bedrock()(id);
}
