import { adminClient } from "@/lib/admin";

export const dynamic = "force-dynamic";

// Reads one row through the Data API so that a request really reaches the database. The
// keep-alive schedule calls this; see infra/keepalive.
export async function GET() {
  const { error } = await adminClient().from("tenant").select("id").limit(1);
  return Response.json({ ok: !error }, { status: error ? 503 : 200, headers: { "cache-control": "no-store" } });
}
