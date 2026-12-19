"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { controlClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

export type SchemeStatus = "draft" | "confirmed" | "unsupported";
type FilterKey = "all" | SchemeStatus;

export interface SchemeListRow {
  id: string;
  version: number;
  status: SchemeStatus;
  schemeCode: string;
  brandName: string;
  validFrom: string | null;
  validTo: string | null;
  claimDeadline: string | null;
  benefit: string | null;
  revisions: number;
}

export interface SchemesTableProps {
  versions: readonly SchemeListRow[];
}

const FILTER_OPTIONS: readonly { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Needs review" },
  { key: "confirmed", label: "Confirmed" },
  { key: "unsupported", label: "Not supported yet" },
];

export function schemeStatusMeta(status: SchemeStatus): { label: string; tone: StatusTone; icon: StatusIcon } {
  switch (status) {
    case "confirmed":
      return { label: "Confirmed", tone: "ok", icon: "check" };
    case "draft":
      return { label: "Needs review", tone: "check", icon: "clock" };
    case "unsupported":
      return { label: "Not supported yet", tone: "neutral", icon: "alert" };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const shortDate = (d: string) => (isoDate.test(d) ? formatDate(d) : d);

export function formatValidity(validFrom: string | null, validTo: string | null): string {
  if (!validFrom || !validTo) return "Not read yet";
  return `${shortDate(validFrom)} to ${shortDate(validTo)}`;
}

const codeOf = (v: SchemeListRow) => (v.schemeCode.startsWith("UNREAD-") ? "New circular" : v.schemeCode);

export function SchemesTable({ versions }: SchemesTableProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterKey>("all");
  const [brand, setBrand] = useState("");

  const trimmed = query.trim().toLowerCase();
  const brands = [...new Set(versions.map((v) => v.brandName).filter(Boolean))].sort();
  const counts: Record<FilterKey, number> = { all: versions.length, draft: 0, confirmed: 0, unsupported: 0 };
  for (const v of versions) counts[v.status] += 1;

  const filtered = versions.filter((v) => {
    if (statusFilter !== "all" && v.status !== statusFilter) return false;
    if (brand && v.brandName !== brand) return false;
    if (!trimmed) return true;
    return (
      v.schemeCode.toLowerCase().includes(trimmed) ||
      v.brandName.toLowerCase().includes(trimmed) ||
      (v.benefit ?? "").toLowerCase().includes(trimmed) ||
      `v${v.version}`.includes(trimmed)
    );
  });

  const hasFilters = trimmed.length > 0 || statusFilter !== "all" || brand !== "";
  const reset = () => {
    setQuery("");
    setStatusFilter("all");
    setBrand("");
  };

  return (
    <section aria-labelledby="schemes-list-heading" className="panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 id="schemes-list-heading" className="section-title">
            Scheme registry
          </h2>
          <p className="meta tabular">
            {hasFilters
              ? `Showing ${filtered.length.toLocaleString("en-IN")} of ${versions.length.toLocaleString("en-IN")}`
              : `${versions.length.toLocaleString("en-IN")} ${versions.length === 1 ? "version" : "versions"}`}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            aria-label="Filter by brand"
            className={`${controlClass} sm:w-44`}
          >
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search schemes"
              placeholder="Search scheme, brand or benefit"
              className={`${controlClass} pl-10 [&::-webkit-search-cancel-button]:hidden ${query ? "pr-11" : ""}`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear scheme search"
                className="absolute top-0 right-0 inline-flex size-11 cursor-pointer items-center justify-center rounded-r-control text-ink-muted transition-[color] duration-[160ms] hover:text-ink md:size-[38px]"
              >
                <X aria-hidden className="size-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div role="group" aria-label="Filter schemes by review status" className="overflow-x-auto border-b border-line bg-sheet">
        <div className="flex min-w-max px-2 sm:px-3">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.key;
            const count = counts[opt.key];
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(opt.key)}
                className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 font-sans text-sm whitespace-nowrap transition-[color,border-color,background-color] duration-[160ms] ${
                  active
                    ? "border-stamp font-semibold text-stamp"
                    : "border-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink"
                }`}
              >
                <span>{opt.label}</span>
                <span className="tabular text-sm">{count.toLocaleString("en-IN")}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center font-sans sm:px-6">
          <p className="text-base font-semibold text-ink">No matching schemes</p>
          <p className="mt-1 text-sm text-ink-secondary">
            {trimmed ? `No schemes match "${query.trim()}" in this view.` : "No scheme versions match these filters."}
          </p>
          <div className="mt-4 flex justify-center">
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              Reset filters
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Scheme</th>
                  <th scope="col">Brand</th>
                  <th scope="col">Benefit</th>
                  <th scope="col">Valid</th>
                  <th scope="col">Claim deadline</th>
                  <th scope="col" className="num">
                    Revisions
                  </th>
                  <th scope="col">Review</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => {
                  const badge = schemeStatusMeta(v.status);
                  return (
                    <tr key={v.id}>
                      <td className="whitespace-nowrap">
                        <Link href={`/schemes/${v.id}`} className="font-semibold text-stamp no-underline hover:underline">
                          {codeOf(v)}
                        </Link>
                        <span className="tabular ml-1.5 text-ink-secondary">v{v.version}</span>
                      </td>
                      <td className="whitespace-nowrap">{v.brandName}</td>
                      <td className="text-ink-secondary">{v.benefit ?? "Not read yet"}</td>
                      <td className="tabular whitespace-nowrap text-ink-secondary">{formatValidity(v.validFrom, v.validTo)}</td>
                      <td className="tabular whitespace-nowrap text-ink-secondary">
                        {v.claimDeadline ? shortDate(v.claimDeadline) : "Not stated"}
                      </td>
                      <td className="num">{v.revisions}</td>
                      <td>
                        <StatusPill tone={badge.tone} icon={badge.icon} label={badge.label} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line font-sans md:hidden">
            {filtered.map((v) => {
              const badge = schemeStatusMeta(v.status);
              return (
                <li key={v.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/schemes/${v.id}`}
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-stamp no-underline hover:underline"
                      >
                        <span className="truncate">{codeOf(v)}</span>
                        <span className="tabular font-normal text-ink-secondary">v{v.version}</span>
                      </Link>
                      <p className="text-sm text-ink">{v.brandName}</p>
                    </div>
                    <StatusPill tone={badge.tone} icon={badge.icon} label={badge.label} className="mt-2 shrink-0" />
                  </div>
                  <dl className="meta tabular mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                    <dt>Benefit</dt>
                    <dd className="text-ink">{v.benefit ?? "Not read yet"}</dd>
                    <dt>Valid</dt>
                    <dd className="text-ink">{formatValidity(v.validFrom, v.validTo)}</dd>
                    <dt>Deadline</dt>
                    <dd className="text-ink">{v.claimDeadline ? shortDate(v.claimDeadline) : "Not stated"}</dd>
                    <dt>Revisions</dt>
                    <dd className="text-ink">{v.revisions}</dd>
                  </dl>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
