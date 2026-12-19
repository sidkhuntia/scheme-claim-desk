import type { Metadata } from "next";
import { PageHeader } from "@/components/desk/PageHeader";
import { requireTenant } from "@/lib/tenancy";
import { DailyForm } from "./DailyForm";

export const metadata: Metadata = { title: "Daily check | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function DailyPage() {
  const { tenant } = await requireTenant();
  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Daily check"
        description="Check today's invoices before they are dispatched. Each line is judged against your confirmed schemes and the retailer's month so far. Nothing is saved until you confirm."
      />
      <DailyForm isDemo={tenant.isDemo} />
    </main>
  );
}
