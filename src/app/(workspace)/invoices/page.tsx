import type { Metadata } from "next";
import { FileSpreadsheet } from "lucide-react";
import { PageHeader } from "@/components/desk/PageHeader";
import { userClient } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Invoices | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  await requireTenant();
  const db = await userClient();
  const batches = await db
    .from("import_batch")
    .select("id, file_name, line_count, created_at")
    .order("created_at", { ascending: false })
    .limit(10);
  const list =
    (batches.data as { id: string; file_name: string; line_count: number; created_at: string }[] | null) ?? [];

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Invoices"
        description="Import the sales register you export from your billing software. Each line is checked against your confirmed schemes on the Results page."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <RegisterForm />

        <section
          aria-labelledby="recent-imports-heading"
          className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
            <h2 id="recent-imports-heading" className="font-sans text-base font-semibold text-ink">
              Recent imports
            </h2>
            {list.length > 0 && (
              <span className="tabular font-sans text-sm text-ink-muted">Last {list.length}</span>
            )}
          </div>

          {list.length === 0 ? (
            <div className="px-5 py-8 text-center font-sans">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-control bg-surface-subtle text-ink-muted">
                <FileSpreadsheet aria-hidden className="size-5" />
              </div>
              <p className="text-sm font-semibold text-ink">Nothing imported yet</p>
              <p className="mt-1 text-sm text-ink-muted">
                Upload a CSV or Excel sales register on the left to inspect columns and import lines.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line font-sans text-sm">
              {list.map((b) => (
                <li key={b.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-stamp">
                    <FileSpreadsheet aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p title={b.file_name} className="truncate font-semibold text-ink">
                      {b.file_name}
                    </p>
                    <p className="tabular mt-0.5 text-ink-muted">
                      {b.line_count.toLocaleString("en-IN")} new {b.line_count === 1 ? "line" : "lines"} ·{" "}
                      {formatDate(b.created_at.slice(0, 10))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
