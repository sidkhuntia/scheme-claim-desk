import "server-only";
import type { NavCounts } from "@/components/site/nav";
import type { userClient } from "@/lib/db";
import { loadLatestRun } from "@/imports/store";
import { ATTENTION } from "@/results/labels";

type Db = Awaited<ReturnType<typeof userClient>>;

// Counts for the sidebar, each read from stored records. A count that cannot be read is left out
// rather than guessed, so the sidebar never shows a number that is not true.
export async function loadNavCounts(db: Db): Promise<NavCounts> {
  const out: NavCounts = {};
  try {
    const run = await loadLatestRun(db);
    const [needsAttention, drafts] = await Promise.all([
      run
        ? db.from("line_result").select("id", { count: "exact", head: true }).eq("run_id", run.id).in("status", [...ATTENTION])
        : Promise.resolve(null),
      db.from("claim").select("id", { count: "exact", head: true }).eq("status", "draft"),
    ]);
    if (needsAttention && !needsAttention.error && typeof needsAttention.count === "number") out.results = needsAttention.count;
    if (!drafts.error && typeof drafts.count === "number") out.claims = drafts.count;
  } catch {
    return {};
  }
  return out;
}
