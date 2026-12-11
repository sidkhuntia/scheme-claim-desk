import type { Metadata } from "next";
import { requireTenant } from "@/lib/tenancy";

export const metadata: Metadata = { title: "Dashboard | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { tenant } = await requireTenant();
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 xl:px-0">
      <h1 className="heading">{tenant.name}</h1>
      <p className="mt-2">No schemes yet. Upload a brand&apos;s scheme circular to start.</p>
    </main>
  );
}
