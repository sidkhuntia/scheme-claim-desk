import type { Metadata } from "next";
import Link from "next/link";
import { Download, Package, Search } from "lucide-react";
import { cleanTerm, itemFilter, ITEM_PAGE_SIZE, parsePage } from "@/catalogue/search";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { controlClass } from "@/components/field-styles";
import { Button, buttonVariants } from "@/components/ui/button";
import { rows } from "@/lib/data";
import { userClient } from "@/lib/db";
import { formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = { title: "Item catalogue | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

type Item = { id: string; code: string; name: string; pack_size: number; unit: string; mrp_paise: number; brand_id: string };

export default async function CataloguePage({ searchParams }: { searchParams: Promise<{ q?: string; brand?: string; page?: string }> }) {
  await requireTenant();
  const sp = await searchParams;
  const db = await userClient();
  const brandList = rows<{ id: string; name: string }>((await db.from("brand").select("id, name").order("name")).data);
  const term = cleanTerm(sp.q);
  const brand = brandList.find((b) => b.id === sp.brand)?.id ?? "";
  const page = parsePage(sp.page);
  const from = (page - 1) * ITEM_PAGE_SIZE;

  let query = db
    .from("sku")
    .select("id, code, name, pack_size, unit, mrp_paise, brand_id", { count: "exact" })
    .order("code")
    .range(from, from + ITEM_PAGE_SIZE - 1);
  if (brand) query = query.eq("brand_id", brand);
  if (term) {
    const needle = term.toLowerCase();
    query = query.or(itemFilter(term, brandList.filter((b) => b.name.toLowerCase().includes(needle)).map((b) => b.id)));
  }
  const [{ data, count }, total] = await Promise.all([query, db.from("sku").select("id", { count: "exact", head: true })]);
  const items = rows<Item>(data);
  const matching = count ?? items.length;
  const totalItems = total.count ?? 0;
  const brandName = new Map(brandList.map((b) => [b.id, b.name]));
  const pages = Math.max(1, Math.ceil(matching / ITEM_PAGE_SIZE));
  const hasFilters = term !== "" || brand !== "";
  const href = (p: number) => {
    const next = new URLSearchParams();
    if (term) next.set("q", term);
    if (brand) next.set("brand", brand);
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return qs ? `/catalogue?${qs}` : "/catalogue";
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Item catalogue"
        description="Your item master. A circular names products in the brand's own words, and each one is matched to the items here."
        actions={
          <a href="/templates/item-master-template.csv" download className={buttonVariants({ variant: "outline" })}>
            <Download aria-hidden className="size-4" />
            Download template
          </a>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <ImportForm />

        {totalItems === 0 ? (
          <EmptyState
            icon={<Package aria-hidden className="size-5" />}
            title="No items in your catalogue yet"
            description="Import your item master to add brands and stock items before reading circulars or importing a sales register."
          />
        ) : (
          <section aria-labelledby="items-heading" className="panel overflow-hidden">
            <div className="space-y-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 id="items-heading" className="section-title">
                  Items
                </h2>
                <p className="meta tabular">
                  {hasFilters
                    ? `${matching.toLocaleString("en-IN")} of ${totalItems.toLocaleString("en-IN")} items`
                    : `${totalItems.toLocaleString("en-IN")} items in ${brandList.length.toLocaleString("en-IN")} brands`}
                </p>
              </div>
              <form method="get" action="/catalogue" className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-secondary" />
                  <input
                    type="search"
                    name="q"
                    defaultValue={term}
                    aria-label="Search items by code, name or brand"
                    placeholder="Search code, name or brand"
                    className={`${controlClass} pl-10`}
                  />
                </div>
                <select name="brand" defaultValue={brand} aria-label="Filter by brand" className={`${controlClass} sm:w-48`}>
                  <option value="">All brands</option>
                  {brandList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <Button type="submit">Search</Button>
              </form>
            </div>

            {items.length === 0 ? (
              <div className="px-5 py-10 text-center font-sans sm:px-6">
                <p className="text-base font-semibold text-ink">No matching items</p>
                <p className="mt-1 text-sm text-ink-secondary">Nothing in your catalogue matches these filters.</p>
                <Link href="/catalogue" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-stamp no-underline hover:underline">
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Item</th>
                      <th scope="col" className="hidden sm:table-cell">
                        Brand
                      </th>
                      <th scope="col" className="num">
                        MRP
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id}>
                        <td className="whitespace-nowrap font-semibold">{i.code}</td>
                        <td>
                          {i.name}
                          <span className="meta block sm:hidden">{brandName.get(i.brand_id)}</span>
                        </td>
                        <td className="hidden whitespace-nowrap sm:table-cell">{brandName.get(i.brand_id)}</td>
                        <td className="num">{formatInr(Number(i.mrp_paise), true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {pages > 1 && (
              <nav aria-label="Item pages" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 font-sans text-sm sm:px-6">
                <span className="tabular text-ink-secondary">
                  Page {page} of {pages}
                </span>
                <span className="flex gap-2">
                  {page > 1 && (
                    <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Previous
                    </Link>
                  )}
                  {page < pages && (
                    <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Next
                    </Link>
                  )}
                </span>
              </nav>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
