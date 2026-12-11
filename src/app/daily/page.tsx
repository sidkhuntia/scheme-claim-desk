import type { Metadata } from "next";
import { requireTenant } from "@/lib/tenancy";
import { DailyForm } from "./DailyForm";

export const metadata: Metadata = { title: "Daily check | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function DailyPage() {
  await requireTenant();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 xl:px-0">
      <h1 className="heading">Daily check</h1>
      <p className="mt-2 max-w-prose">
        Paste or upload today&apos;s invoices before they go out. Each line is checked against your confirmed schemes and the
        retailer&apos;s month so far, so a wrong slab is caught while it is still cheap to fix.
      </p>
      <div className="mt-8">
        <DailyForm />
      </div>
    </main>
  );
}
