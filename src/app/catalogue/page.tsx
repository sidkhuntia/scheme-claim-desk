import type { Metadata } from "next";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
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
  for (const s of (skus.data as { brand_id: string }[] | null) ?? []) counts.set(s.brand_id, (counts.get(s.brand_id) ?? 0) + 1);
  const list = (brands.data as { id: string; name: string }[] | null) ?? [];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <h1 className="heading">Catalogue</h1>
      <p className="mt-2 max-w-prose">
        Your item master. Scheme circulars name products in the brand&apos;s own words, and each one is mapped to the
        items here.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <ImportForm />
        <div>
          <h2 className="font-sans text-xl font-bold">Brands</h2>
          {list.length === 0 ? (
            <p className="mt-2">No items yet. Import your item master to begin.</p>
          ) : (
            <table className="mt-3 w-full font-sans">
              <thead>
                <tr className="border-b border-line text-left text-sm text-ink-muted">
                  <th className="py-2 font-medium">Brand</th>
                  <th className="py-2 text-right font-medium">Items</th>
                </tr>
              </thead>
              <tbody>
                {list.map((b) => (
                  <tr key={b.id} className="border-b border-line">
                    <td className="py-2">{b.name}</td>
                    <td className="tabular py-2 text-right">{counts.get(b.id) ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
