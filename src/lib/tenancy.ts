import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { adminClient, userClient } from "@/lib/db";
import { requireUser, type SessionUser } from "@/lib/auth/session";

export type Tenant = { id: string; name: string; isDemo: boolean };

// The distributor the signed-in user belongs to, read as the user so that RLS decides.
export const getTenant = cache(async (): Promise<Tenant | null> => {
  const db = await userClient();
  const { data: memberships } = await db.from("membership").select("tenant_id").limit(1);
  const tenantId = (memberships as { tenant_id: string }[] | null)?.[0]?.tenant_id;
  if (!tenantId) return null;
  const { data } = await db.from("tenant").select("id, name, is_demo").eq("id", tenantId).limit(1);
  const row = (data as { id: string; name: string; is_demo: boolean }[] | null)?.[0];
  return row ? { id: row.id, name: row.name, isDemo: row.is_demo } : null;
});

export async function requireTenant(): Promise<{ user: SessionUser; tenant: Tenant }> {
  const user = await requireUser();
  const tenant = await getTenant();
  if (!tenant) redirect("/setup");
  return { user, tenant };
}

// Tenants and memberships are written by the server only. The user id comes from the session.
export async function createTenant(user: SessionUser, name: string): Promise<{ ok: true } | { ok: false }> {
  const admin = adminClient();
  const made = await admin.from("tenant").insert({ name }).select("id");
  const tenantId = (made.data as { id: string }[] | null)?.[0]?.id;
  if (made.error || !tenantId) return { ok: false };
  const joined = await admin.from("membership").insert({ tenant_id: tenantId, user_id: user.id, role: "owner" });
  if (joined.error) {
    await admin.from("tenant").delete().eq("id", tenantId);
    return { ok: false };
  }
  return { ok: true };
}
