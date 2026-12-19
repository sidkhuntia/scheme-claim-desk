import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { backendEnv } from "@/lib/auth/env";

// service_role: bypasses RLS. Only for writes the server computes (findings, ai_usage, letters,
// clearing s3_key). Never import this from client code or expose it through a server action.
// Kept apart from db.ts so scripts can use it without pulling in Next's request APIs.
export function adminClient(db?: { timeout: number; retry: boolean }) {
  const { url } = backendEnv();
  return createClient(url, { awsCredentialsProvider: fromNodeProviderChain(), ...(db && { db }) });
}
