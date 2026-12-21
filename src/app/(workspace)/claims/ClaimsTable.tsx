"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, X } from "lucide-react";
import type { DeadlineState } from "@/claims/deadline";
import { CLAIM_STATUSES, monthLabel, STATUS_TEXT, type ClaimStatus } from "@/claims/types";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { controlClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/format";

export type ClaimFilter = "all" | "awaiting" | ClaimStatus;
type FilterKey = ClaimFilter;

export interface ClaimListRow {
  id: string;
  schemeCode: string;
  brandName: string;
  monthText: string;
  period: string;
  awaiting: boolean;
  totalPaise: number;
  settledPaise: number;
  status: ClaimStatus;
  deadlineTextDate: string | null;
  deadlineKind: DeadlineState["kind"];
  deadlineNote: string | null;
}

export interface ClaimsTableProps {
  claims: readonly ClaimListRow[];
  initialFilter?: ClaimFilter;
}

const FILTER_OPTIONS: readonly { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "awaiting", label: "Awaiting payment" },
  ...CLAIM_STATUSES.map((status) => ({ key: status, label: STATUS_TEXT[status] })),
];

function claimStatusMeta(status: ClaimStatus): { tone: StatusTone; icon: StatusIcon } {
  switch (status) {
    case "draft":
      return { tone: "neutral", icon: "clock" };
    case "filed":
      return { tone: "stamp", icon: "check" };
    case "part_settled":
      return { tone: "check", icon: "alert" };
    case "settled":
      return { tone: "ok", icon: "check" };
    case "disputed":
      return { tone: "violation", icon: "error" };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function deadlineUrgencyClass(kind: DeadlineState["kind"]): string {
  switch (kind) {
    case "passed":
      return "font-semibold text-violation";
    case "soon":
      return "font-semibold text-check";
    case "ok":
    case "none":
      return "text-ink-secondary";
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

export function ClaimsTable({ claims, initialFilter = "all" }: ClaimsTableProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterKey>(initialFilter);
  const [brand, setBrand] = useState("");
  const [period, setPeriod] = useState("");
  const brands = [...new Set(claims.map((c) => c.brandName).filter(Boolean))].sort();
  const periods = [...new Set(claims.map((c) => c.period))].sort().reverse();

  const trimmed = query.trim().toLowerCase();
  const counts: Record<FilterKey, number> = {
    all: claims.length,
    awaiting: claims.filter((c) => c.awaiting).length,
    draft: 0,
    filed: 0,
    part_settled: 0,
    settled: 0,
    disputed: 0,
  };
  for (const c of claims) {
    counts[c.status] += 1;
  }

  const filtered = claims.filter((c) => {
    if (statusFilter === "awaiting" ? !c.awaiting : statusFilter !== "all" && c.status !== statusFilter) return false;
    if (brand && c.brandName !== brand) return false;
    if (period && c.period !== period) return false;
    if (!trimmed) return true;
    return (
      c.schemeCode.toLowerCase().includes(trimmed) ||
      c.brandName.toLowerCase().includes(trimmed) ||
      c.monthText.toLowerCase().includes(trimmed)
    );
  });

  const filteredTotalPaise = filtered.reduce((sum, c) => sum + c.totalPaise, 0);
  const hasFilters = trimmed.length > 0 || statusFilter !== "all" || brand !== "" || period !== "";

  return (
    <section aria-labelledby="claims-list-heading" className="panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h2 id="claims-list-heading" className="section-title">
            Claims ledger
          </h2>
          <p className="tabular font-sans text-sm text-ink-muted">
            {hasFilters
              ? `Showing ${filtered.length.toLocaleString("en-IN")} of ${claims.length.toLocaleString("en-IN")} ${claims.length === 1 ? "claim" : "claims"} · ${formatInr(filteredTotalPaise)}`
              : `${claims.length.toLocaleString("en-IN")} ${claims.length === 1 ? "claim" : "claims"} · ${formatInr(filteredTotalPaise)} total`}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Filter by brand" className={`${controlClass} sm:w-40`}>
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Filter by month" className={`${controlClass} sm:w-40`}>
            <option value="">All months</option>
            {periods.map((p) => (
              <option key={p} value={p}>
                {monthLabel(p, 1)}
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
            aria-label="Search claims by scheme, brand, or month"
            placeholder="Search scheme, brand, or month"
            className={`${controlClass} pl-10 [&::-webkit-search-cancel-button]:hidden ${query ? "pr-11" : ""}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear claim search"
              className="absolute top-0 right-0 inline-flex size-11 cursor-pointer items-center justify-center rounded-r-control text-ink-muted transition-[color] duration-[160ms] hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
        </div>
      </div>

      <div
        role="group"
        aria-label="Filter claims by status"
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
                    ? "border-stamp font-semibold text-stamp"
                    : "border-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`tabular text-sm ${
                    active
                      ? "text-stamp"
                      : opt.key === "disputed" && count > 0
                        ? "font-semibold text-violation"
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
          <p className="text-base font-semibold text-ink">No matching claims</p>
          <p className="mt-1 text-sm text-ink-muted">
            {trimmed
              ? `No claims match "${query.trim()}" in this view.`
              : "No claims currently have this status."}
          </p>
          <div className="mt-4 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
                setBrand("");
                setPeriod("");
              }}
            >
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
                  <th scope="col">Month</th>
                  <th scope="col" className="num">
                    Claim
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Deadline</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const badge = claimStatusMeta(c.status);
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/claims/${c.id}`} className="font-semibold text-stamp no-underline hover:underline">
                          {c.schemeCode}
                        </Link>
                        {c.brandName && <p className="meta">{c.brandName}</p>}
                      </td>
                      <td className="tabular whitespace-nowrap">{c.monthText}</td>
                      <td className="num font-semibold">{formatInr(c.totalPaise, true)}</td>
                      <td>
                        <StatusPill tone={badge.tone} icon={badge.icon} label={STATUS_TEXT[c.status]} />
                        {c.settledPaise > 0 && <p className="meta tabular mt-1">Paid {formatInr(c.settledPaise)}</p>}
                      </td>
                      <td>
                        {c.deadlineTextDate ? (
                          <>
                            <p className="tabular text-ink-secondary">By {c.deadlineTextDate}</p>
                            {c.deadlineNote && <p className={deadlineUrgencyClass(c.deadlineKind)}>{c.deadlineNote}</p>}
                          </>
                        ) : (
                          <span className="text-ink-secondary">{c.status === "draft" ? "Not stated" : "Already filed"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line font-sans md:hidden">
            {filtered.map((c) => {
              const badge = claimStatusMeta(c.status);
              return (
                <li key={c.id} className="space-y-2.5 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/claims/${c.id}`}
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-stamp no-underline hover:underline"
                      >
                        <span className="truncate">{c.schemeCode}</span>
                        <ArrowRight aria-hidden className="size-4 shrink-0" />
                      </Link>
                      <p className="text-sm text-ink-muted">
                        {c.brandName ? `${c.brandName} · ` : ""}
                        <span className="tabular">{c.monthText}</span>
                      </p>
                    </div>
                    <p className="tabular shrink-0 pt-2 text-base font-bold text-ink">{formatInr(c.totalPaise)}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                    <StatusPill tone={badge.tone} icon={badge.icon} label={STATUS_TEXT[c.status]} />
                    {c.settledPaise > 0 && (
                      <span className="tabular text-ink-muted">Paid {formatInr(c.settledPaise)}</span>
                    )}
                  </div>

                  {c.deadlineTextDate && (
                    <p className="text-sm">
                      <span className="tabular text-ink-muted">By {c.deadlineTextDate}</span>
                      {c.deadlineNote && (
                        <>
                          {" · "}
                          <span className={deadlineUrgencyClass(c.deadlineKind)}>{c.deadlineNote}</span>
                        </>
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
