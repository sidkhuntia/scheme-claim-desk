import type { Metadata } from "next";
import { PageHeader } from "@/components/desk/PageHeader";
import { requireTenant } from "@/lib/tenancy";
import { DailyForm } from "./DailyForm";

export const metadata: Metadata = { title: "Daily check | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function DailyPage() {
  await requireTenant();
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Daily check"
        description="Paste or upload today's invoices before they go out. Each line is checked against your confirmed schemes and the retailer's month so far, so a wrong slab is caught while it is still cheap to fix."
      />
      <DailyForm />
    </main>
  );
}
