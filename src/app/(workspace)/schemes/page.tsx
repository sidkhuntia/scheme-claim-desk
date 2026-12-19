import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, FileText } from "lucide-react";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { Button } from "@/components/ui/button";
import { listBrands, listVersions } from "@/intake/store";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
import { SchemesTable } from "./SchemesTable";
import { UploadDialog } from "./UploadDialog";

export const metadata: Metadata = { title: "Schemes | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function SchemesPage({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  await requireTenant();
  const { confirmed } = await searchParams;
  const db = await userClient();
  const [brands, versions] = await Promise.all([listBrands(db), listVersions(db)]);

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Schemes"
        description="Brand circulars, the rule read from each, and whether it has been verified against the exact wording."
        actions={
          brands.length === 0 ? (
            <Button asChild>
              <Link href="/catalogue">Import items first</Link>
            </Button>
          ) : (
            <UploadDialog brands={brands} />
          )
        }
      />

      {confirmed && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-sheet border border-ok/25 bg-ok-tint px-4 py-3 font-sans text-sm text-ok"
        >
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>Confirmed. Invoices are checked against this version from now on.</span>
        </div>
      )}

      {versions.length === 0 ? (
        <EmptyState
          icon={<FileText aria-hidden className="size-5" />}
          title="No circulars yet"
          description={
            brands.length === 0
              ? "Import your item catalogue first, so scheme products can be matched to your items. Uploaded circulars then appear here."
              : "Upload a brand circular. Each value read from it is shown beside the words it came from, and nothing is used until you confirm it."
          }
        />
      ) : (
        <SchemesTable versions={versions} />
      )}
    </main>
  );
}
