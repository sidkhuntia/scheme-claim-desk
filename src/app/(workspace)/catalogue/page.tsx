import type { Metadata } from "next";
import { Package } from "lucide-react";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
import { CatalogueTable, type CatalogueBrandRow } from "./CatalogueTable";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = { title: "Catalogue | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function CataloguePage() {
  await requireTenant();
  const db = await userClient();
  const [brands, skus] = await Promise.all([
    db.from("brand").select("id, name").order("name"),
    db.from("sku").select("brand_id"),
  ]);
  const counts = new Map<string, number>();
  const skuRows = (skus.data as { brand_id: string }[] | null) ?? [];
  for (const s of skuRows) counts.set(s.brand_id, (counts.get(s.brand_id) ?? 0) + 1);
  const brandRows: CatalogueBrandRow[] = ((brands.data as { id: string; name: string }[] | null) ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    skuCount: counts.get(b.id) ?? 0,
  }));

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Catalogue"
        description="Your item master. Scheme circulars name products in the brand's own words, and each one is mapped to the items here."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <ImportForm />

        {brandRows.length === 0 ? (
          <EmptyState
            icon={<Package aria-hidden className="size-5" />}
            title="No items in your catalogue yet"
            description="Import your item master CSV on the left to add brands and stock items before mapping scheme circulars or sales registers."
          />
        ) : (
          <CatalogueTable brands={brandRows} totalSkus={skuRows.length} />
        )}
      </div>
    </main>
  );
}
