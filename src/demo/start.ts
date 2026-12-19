import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { backendEnv } from "@/lib/auth/env";
import { adminClient } from "@/lib/admin";
import type { SessionUser } from "@/lib/auth/session";
import { runEvaluation } from "@/results/run";
import { DEMO_TTL_HOURS } from "./account";
import { freshDemoTenant, seedCatalogue, seedFiledClaims, seedHistory, seedRules } from "./seed";

// One at a time per demo user: a double click or two tabs must not tear down each other's data.
// Different visitors run side by side, because they never touch the same tenant.
const queue = new Map<string, Promise<void>>();

// Puts the user's own demo distributor back to where the story starts: the catalogue and three
// months of invoices imported, the schemes confirmed, the latest check run, and October and
// November filed. Only tenants this user belongs to are ever replaced.
export async function resetDemo(user: SessionUser): Promise<void> {
  const previous = queue.get(user.id) ?? Promise.resolve();
  const job = previous.catch(() => undefined).then(() => build(user));
  queue.set(user.id, job);
  try {
    await job;
  } finally {
    if (queue.get(user.id) === job) queue.delete(user.id);
  }
}

async function build(user: SessionUser): Promise<void> {
  const admin = adminClient();
  const tenantId = await freshDemoTenant(admin, user.id);
  try {
    const ref = await seedCatalogue(admin, tenantId);
    await seedHistory(admin, tenantId, ref);
    await seedRules(admin, tenantId, user.id, ref);
    // As the user, so the check runs under the same row level security as in the app. Built from the
    // user given, because a first start sets the session cookie in the same request.
    const { url, publishableKey } = backendEnv();
    const db = createClient(url, publishableKey, { webTokenProvider: () => user.accessToken });
    const checked = await runEvaluation(db, tenantId);
    if (!checked.ok) throw new Error(checked.message);
    await seedFiledClaims(admin, tenantId);
  } catch (error) {
    // A partial sample would otherwise look like a successful return visit.
    await admin.from("tenant").delete().eq("id", tenantId).eq("is_demo", true);
    throw error;
  }
}

// Demo workspaces are throwaway. Anything flagged as a demo and older than the time to live goes,
// with everything under it. A real distributor is never flagged, so is never touched.
export async function purgeStaleDemos(): Promise<void> {
  const cutoff = new Date(Date.now() - DEMO_TTL_HOURS * 3_600_000).toISOString();
  await adminClient().from("tenant").delete().eq("is_demo", true).lt("created_at", cutoff);
}
