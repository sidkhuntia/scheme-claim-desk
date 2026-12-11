import type { Storage } from "./s3";

// Deletes every key and says how many it could not delete. deleteObject is idempotent (a missing
// key counts as deleted), so running this twice after a partial failure converges.
export async function deleteObjects(
  storage: Pick<Storage, "deleteObject">,
  keys: string[],
): Promise<{ failed: number }> {
  let failed = 0;
  for (const key of new Set(keys)) {
    try {
      const result = await storage.deleteObject(key);
      if (!result.ok) {
        failed++;
        console.error("storage.deleteObjects: not deleted", result.reason);
      }
    } catch (error) {
      failed++;
      console.error("storage.deleteObjects: failed", error instanceof Error ? error.name : "unknown");
    }
  }
  return { failed };
}
