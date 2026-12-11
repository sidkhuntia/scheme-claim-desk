import type { Metadata } from "next";
import { userClient } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Invoices | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  await requireTenant();
  const db = await userClient();
  const batches = await db.from("import_batch").select("id, file_name, line_count, created_at").order("created_at", { ascending: false }).limit(10);
  const list = (batches.data as { id: string; file_name: string; line_count: number; created_at: string }[] | null) ?? [];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <h1 className="heading">Invoices</h1>
      <p className="mt-2 max-w-prose">Import the sales register you export from your billing software. Each line is checked against your confirmed schemes on the Results page.</p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[3fr_2fr]">
        <RegisterForm />
        <div>
          <h2 className="font-sans text-xl font-bold">Recent imports</h2>
          {list.length === 0 ? (
            <p className="mt-2">Nothing imported yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line font-sans">
              {list.map((b) => (
                <li key={b.id} className="py-2">
                  {b.file_name}
                  <br />
                  <span className="text-sm text-ink-muted">
                    {b.line_count.toLocaleString("en-IN")} new lines · {formatDate(b.created_at.slice(0, 10))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
