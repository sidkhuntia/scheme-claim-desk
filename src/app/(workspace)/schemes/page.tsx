import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, FileText, Package } from "lucide-react";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { Button } from "@/components/ui/button";
import { listBrands, listVersions } from "@/intake/store";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
import { SchemesTable } from "./SchemesTable";
import { UploadForm } from "./UploadForm";

export const metadata: Metadata = { title: "Schemes | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function SchemesPage({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  await requireTenant();
  const { confirmed } = await searchParams;
  const db = await userClient();
  const [brands, versions] = await Promise.all([listBrands(db), listVersions(db)]);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Schemes"
        description="Upload brand scheme circulars, verify each extracted rule against the exact wording, and confirm versions before checking invoices."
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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:items-start">
        {brands.length === 0 ? (
          <EmptyState
            icon={<Package aria-hidden className="size-5" />}
            title="Import your item master first"
            description="Add your brands and stock items in the catalogue before uploading circulars, so scheme products can be matched to your items."
            action={
              <Button asChild size="sm">
                <Link href="/catalogue">Go to Catalogue</Link>
              </Button>
            }
          />
        ) : (
          <UploadForm brands={brands} />
        )}

        {versions.length === 0 ? (
          <EmptyState
            icon={<FileText aria-hidden className="size-5" />}
            title="No circulars yet"
            description={
              brands.length === 0
                ? "Once your catalogue is imported, uploaded brand circulars will appear here for rule verification."
                : "Upload a brand scheme circular to extract its slabs, dates, and covered items for review."
            }
          />
        ) : (
          <SchemesTable versions={versions} />
        )}
      </div>
    </main>
  );
}
