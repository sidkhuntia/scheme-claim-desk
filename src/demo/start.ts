import "server-only";
import { adminClient, userClient } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { runEvaluation } from "@/results/run";
import { freshDemoTenant, seedCatalogue, seedFiledClaims, seedHistory, seedRules } from "./seed";

// One at a time per server: two people arriving together must not each tear down the other's data.
let running: Promise<void> | null = null;

// Puts the demo distributor back to where the story starts: the catalogue and three months of
// invoices imported, the schemes confirmed, the latest check run, and October and November filed.
export async function resetDemo(user: SessionUser): Promise<void> {
  while (running) await running.catch(() => undefined);
  running = (async () => {
    const admin = adminClient();
    const tenantId = await freshDemoTenant(admin, user.id);
    const ref = await seedCatalogue(admin, tenantId);
    await seedHistory(admin, tenantId, ref);
    await seedRules(admin, tenantId, user.id, ref);
    const checked = await runEvaluation(await userClient(), tenantId);
    if (!checked.ok) throw new Error(checked.message);
    await seedFiledClaims(admin, tenantId);
  })();
  try {
    await running;
  } finally {
    running = null;
  }
}
