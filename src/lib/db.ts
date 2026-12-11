import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { backendEnv } from "@/lib/auth/env";
import { requireUser } from "@/lib/auth/session";

export { adminClient } from "@/lib/admin";

// The signed-in user's client: their JWT, so RLS applies. Redirects to sign-in without a session.
export async function userClient() {
  const user = await requireUser();
  const { url, publishableKey } = backendEnv();
  return createClient(url, publishableKey, {
    webTokenProvider: () => user.accessToken,
  });
}
