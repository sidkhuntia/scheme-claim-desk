"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, X } from "lucide-react";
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

function schemeStatusMeta(status: SchemeStatus): { label: string; tone: StatusTone; icon: StatusIcon } {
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

function formatValidity(validFrom: string | null, validTo: string | null): string {
  if (!validFrom || !validTo) return "Not read yet";
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const from = iso.test(validFrom) ? formatDate(validFrom) : validFrom;
  const to = iso.test(validTo) ? formatDate(validTo) : validTo;
  return `${from} to ${to}`;
}

export function SchemesTable({ versions }: SchemesTableProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterKey>("all");

  const trimmed = query.trim().toLowerCase();
  const counts: Record<FilterKey, number> = {
    all: versions.length,
    draft: 0,
    confirmed: 0,
    unsupported: 0,
  };
  for (const v of versions) {
    counts[v.status] += 1;
  }

  const filtered = versions.filter((v) => {
    if (statusFilter !== "all" && v.status !== statusFilter) return false;
    if (!trimmed) return true;
    return (
      v.schemeCode.toLowerCase().includes(trimmed) ||
      v.brandName.toLowerCase().includes(trimmed) ||
      `v${v.version}`.includes(trimmed)
    );
  });

  const hasFilters = trimmed.length > 0 || statusFilter !== "all";

  return (
    <section
      aria-labelledby="schemes-list-heading"
      className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
    >
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h2 id="schemes-list-heading" className="font-sans text-base font-semibold text-ink">
            Your schemes
          </h2>
          <p className="tabular font-sans text-sm text-ink-muted">
            {hasFilters
              ? `Showing ${filtered.length.toLocaleString("en-IN")} of ${versions.length.toLocaleString("en-IN")} ${versions.length === 1 ? "scheme" : "schemes"}`
              : `${versions.length.toLocaleString("en-IN")} ${versions.length === 1 ? "circular version" : "circular versions"}`}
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
            aria-label="Search schemes or brands"
            placeholder="Search scheme or brand"
            className={`${controlClass} pl-10 [&::-webkit-search-cancel-button]:hidden ${query ? "pr-11" : ""}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear scheme search"
              className="absolute top-0 right-0 inline-flex size-11 cursor-pointer items-center justify-center rounded-r-control text-ink-muted transition-[color] duration-[160ms] hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div
        role="group"
        aria-label="Filter schemes by status"
        className="overflow-x-auto border-b border-line bg-sheet"
      >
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
                    ? "border-stamp bg-stamp-tint/50 font-semibold text-stamp"
                    : "border-transparent text-ink-muted hover:bg-surface-subtle/60 hover:text-ink"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`tabular text-sm ${
                    active
                      ? "text-stamp"
                      : opt.key === "draft" && count > 0
                        ? "font-semibold text-check"
                        : "text-ink-muted"
                  }`}
                >
                  {count.toLocaleString("en-IN")}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center font-sans sm:px-6">
          <p className="text-base font-semibold text-ink">No matching schemes</p>
          <p className="mt-1 text-sm text-ink-muted">
            {trimmed
              ? `No schemes match "${query.trim()}" in this view.`
              : "No scheme versions have this status right now."}
          </p>
          <div className="mt-4 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
            >
              Reset filters
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full font-sans text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-subtle text-left text-ink-muted">
                  <th scope="col" className="py-3 pr-4 pl-6 font-semibold">
                    Scheme
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Brand
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Valid
                  </th>
                  <th scope="col" className="py-3 pr-6 pl-4 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((v) => {
                  const badge = schemeStatusMeta(v.status);
                  const displayCode = v.schemeCode.startsWith("UNREAD-") ? "New circular" : v.schemeCode;
                  return (
                    <tr key={v.id} className="transition-[background-color] duration-[160ms] hover:bg-surface-subtle/40">
                      <td className="py-3.5 pr-4 pl-6">
                        <Link
                          href={`/schemes/${v.id}`}
                          className="font-semibold text-stamp no-underline hover:underline"
                        >
                          {displayCode}
                        </Link>
                        <span className="tabular ml-1.5 text-ink-muted">v{v.version}</span>
                      </td>
                      <td className="px-4 py-3.5 text-ink">{v.brandName}</td>
                      <td className="tabular px-4 py-3.5 text-ink-muted">
                        {formatValidity(v.validFrom, v.validTo)}
                      </td>
                      <td className="py-3.5 pr-6 pl-4">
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
              const displayCode = v.schemeCode.startsWith("UNREAD-") ? "New circular" : v.schemeCode;
              return (
                <li key={v.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/schemes/${v.id}`}
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-stamp no-underline hover:underline"
                      >
                        <span className="truncate">{displayCode}</span>
                        <span className="tabular font-normal text-ink-muted">v{v.version}</span>
                        <ArrowRight aria-hidden className="size-4 shrink-0" />
                      </Link>
                      <p className="text-sm text-ink">{v.brandName}</p>
                    </div>
                    <StatusPill tone={badge.tone} icon={badge.icon} label={badge.label} className="mt-2 shrink-0" />
                  </div>
                  <p className="tabular mt-2 text-sm text-ink-muted">
                    Valid: {formatValidity(v.validFrom, v.validTo)}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
