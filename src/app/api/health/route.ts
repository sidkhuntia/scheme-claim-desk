import { adminClient } from "@/lib/admin";

export const dynamic = "force-dynamic";

// Leave room for server startup and a second read before the hosting gateway times out.
const attemptMs = 8_000;

async function probe() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // The SDK timeout bounds the HTTP request. Also bound credential lookup and signing.
    const deadline = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), attemptMs);
    });
    const read = adminClient({ timeout: attemptMs, retry: false }).from("tenant").select("id").limit(1);
    const result = await Promise.race([read, deadline]);
    return result !== false && !result.error;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const start = Date.now();
  let ok = await probe();
  if (!ok) {
    // A sleeping backend can wake up during the first attempt. Only retry this read.
    ok = await probe();
    console.warn("Health check retried", { ok, elapsedMs: Date.now() - start });
  }
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
