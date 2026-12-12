"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { controlClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";

export interface CatalogueBrandRow {
  id: string;
  name: string;
  skuCount: number;
}

export interface CatalogueTableProps {
  brands: readonly CatalogueBrandRow[];
  totalSkus: number;
}

export function CatalogueTable({ brands, totalSkus }: CatalogueTableProps) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed ? brands.filter((b) => b.name.toLowerCase().includes(trimmed)) : brands;

  return (
    <section
      aria-labelledby="brands-heading"
      className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
    >
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h2 id="brands-heading" className="font-sans text-base font-semibold text-ink">
            Brands
          </h2>
          <p className="tabular font-sans text-sm text-ink-muted">
            {trimmed
              ? `Showing ${filtered.length.toLocaleString("en-IN")} of ${brands.length.toLocaleString("en-IN")} ${brands.length === 1 ? "brand" : "brands"}`
              : `${brands.length.toLocaleString("en-IN")} ${brands.length === 1 ? "brand" : "brands"} · ${totalSkus.toLocaleString("en-IN")} ${totalSkus === 1 ? "item" : "items"}`}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search brands"
            placeholder="Search brands"
            className={`${controlClass} pl-10 [&::-webkit-search-cancel-button]:hidden ${query ? "pr-11" : ""}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear brand search"
              className="absolute top-0 right-0 inline-flex size-11 cursor-pointer items-center justify-center rounded-r-control text-ink-muted transition-[color] duration-[160ms] hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center font-sans sm:px-6">
          <p className="text-base font-semibold text-ink">No matching brands</p>
          <p className="mt-1 text-sm text-ink-muted">
            No brand in your catalogue matches &ldquo;{query.trim()}&rdquo;.
          </p>
          <div className="mt-4 flex justify-center">
            <Button type="button" variant="outline" size="sm" onClick={() => setQuery("")}>
              Clear search
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full font-sans text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-subtle text-left text-ink-muted">
                <th scope="col" className="py-3 pr-4 pl-5 font-semibold sm:pl-6">
                  Brand
                </th>
                <th scope="col" className="py-3 pr-5 pl-4 text-right font-semibold sm:pr-6">
                  Items
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((b) => (
                <tr key={b.id} className="transition-[background-color] duration-[160ms] hover:bg-surface-subtle/40">
                  <td className="py-3.5 pr-4 pl-5 font-semibold text-ink sm:pl-6">{b.name}</td>
                  <td className="tabular py-3.5 pr-5 pl-4 text-right text-ink sm:pr-6">
                    {b.skuCount.toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
