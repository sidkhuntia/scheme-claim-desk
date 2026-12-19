import { STATUS_LABEL, ATTENTION } from "./labels";
import type { LineStatus } from "@/engine";

// The invoice review page keeps all of its state in the URL, so a view can be shared, reloaded and
// left with Back. Everything arriving from the URL is untrusted: it is checked here, and anything
// invalid falls back to the default instead of failing.

export const VIEWS = ["attention", "all", "matches", "unevaluated"] as const;
export type View = (typeof VIEWS)[number];

export const VIEW_LABEL: Record<View, string> = {
  attention: "Needs attention",
  all: "All",
  matches: "Matches",
  unevaluated: "Not evaluated",
};

export const VIEW_STATUSES: Record<View, readonly LineStatus[]> = {
  attention: ATTENTION,
  all: Object.keys(STATUS_LABEL) as LineStatus[],
  matches: ["qualifies"],
  unevaluated: ["not_evaluated"],
};

export const PAGE_SIZE = 50;
export const MAX_SEARCH = 60;

export type ResultsParams = {
  view: View;
  q: string;
  brand: string | null;
  scheme: string | null;
  status: LineStatus | null;
  page: number;
  evidence: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const isStatus = (v: string | undefined): v is LineStatus => v !== undefined && v in STATUS_LABEL;

// Characters that mean something in a Data API filter. Removed from the search text, so a
// search can never change the shape of the query it is part of.
export const cleanSearch = (raw: string) =>
  raw
    .replace(/[,()*%\\"':;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SEARCH);

export function parseResultsParams(sp: Record<string, string | string[] | undefined>): ResultsParams {
  // Links from before the tabs existed used ?show=all or ?show=<status>.
  const legacy = one(sp.show);
  const rawView = one(sp.view);
  const view: View = (VIEWS as readonly string[]).includes(rawView ?? "") ? (rawView as View) : legacy === "all" ? "all" : isStatus(legacy) ? "all" : "attention";
  const status = isStatus(one(sp.status)) ? (one(sp.status) as LineStatus) : isStatus(legacy) ? legacy : null;
  const brand = one(sp.brand);
  const scheme = one(sp.scheme);
  const evidence = one(sp.evidence);
  const page = Number(one(sp.page));
  return {
    view,
    q: cleanSearch(one(sp.q) ?? ""),
    brand: brand && UUID.test(brand) ? brand : null,
    scheme: scheme && UUID.test(scheme) ? scheme : null,
    status,
    page: Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1,
    evidence: evidence && UUID.test(evidence) ? evidence : null,
  };
}

// The statuses a query should match: the tab's, narrowed to one when a status filter is set.
// Empty when the status filter lies outside the tab, which the page reports as no match.
export function effectiveStatuses(p: Pick<ResultsParams, "view" | "status">): readonly LineStatus[] {
  const inView = VIEW_STATUSES[p.view];
  return p.status ? inView.filter((s) => s === p.status) : inView;
}

// The URL for these params with some overridden. Defaults are left out to keep links short.
export function resultsHref(p: ResultsParams, change: Partial<ResultsParams> = {}): string {
  const next = { ...p, ...change };
  const sp = new URLSearchParams();
  if (next.view !== "attention") sp.set("view", next.view);
  if (next.q) sp.set("q", next.q);
  if (next.brand) sp.set("brand", next.brand);
  if (next.scheme) sp.set("scheme", next.scheme);
  if (next.status) sp.set("status", next.status);
  if (next.page > 1) sp.set("page", String(next.page));
  if (next.evidence) sp.set("evidence", next.evidence);
  const s = sp.toString();
  return s ? `/results?${s}` : "/results";
}

export const hasFilters = (p: ResultsParams) => Boolean(p.q || p.brand || p.scheme || p.status);
