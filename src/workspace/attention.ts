import { deadlineState, deadlineText } from "@/claims/deadline";
import { outstandingPaise } from "@/claims/awaiting";
import { monthLabel, type ClaimStatus } from "@/claims/types";
import { formatInr } from "@/lib/format";
import { staleSentence, type Freshness } from "./freshness";

export type AttentionClaim = {
  id: string;
  schemeCode: string;
  period: string;
  part: number;
  status: ClaimStatus;
  deadline: string | null;
  totalPaise: number;
  settledPaise: number;
};

export type AttentionKind = "deadline_passed" | "deadline_soon" | "stale_check" | "discrepancy" | "disputed" | "draft";

export type AttentionItem = {
  id: string;
  kind: AttentionKind;
  tone: "violation" | "check" | "neutral";
  title: string;
  detail: string;
  // What is at stake: a draft's total, a dispute's balance, the excess given. Zero when no amount applies.
  exposurePaise: number;
  href: string;
  action: string;
};

const TIER: Record<AttentionKind, number> = { deadline_passed: 0, deadline_soon: 1, stale_check: 2, discrepancy: 3, disputed: 4, draft: 5 };

export type AttentionInput = {
  today: string;
  claims: readonly AttentionClaim[];
  // Lines whose discount the schemes do not allow, and the amount given beyond what they allow.
  review: { lines: number; excessPaise: number };
  freshness: Freshness;
};

// The work that needs doing, most urgent first. A passed deadline outranks one that is near; both
// outrank a stale check, which outranks a discrepancy, a dispute and an unfiled draft. Inside a
// kind, the nearest deadline comes first and then the larger amount.
export function buildAttention({ today, claims, review, freshness }: AttentionInput): AttentionItem[] {
  const items: (AttentionItem & { days: number })[] = [];

  for (const c of claims) {
    const label = `${c.schemeCode} ${monthLabel(c.period, c.part)}`;
    const state = deadlineState(c.deadline, c.status, today);
    if (state.kind === "passed" || state.kind === "soon") {
      const passed = state.kind === "passed";
      items.push({
        id: `deadline-${c.id}`,
        kind: passed ? "deadline_passed" : "deadline_soon",
        tone: passed ? "violation" : "check",
        title: label,
        detail: `${deadlineText(state)}. Draft of ${formatInr(c.totalPaise)} is not filed.`,
        exposurePaise: c.totalPaise,
        href: `/claims/${c.id}`,
        action: "Open claim",
        days: passed ? -state.days : state.days,
      });
    } else if (c.status === "draft") {
      items.push({
        id: `draft-${c.id}`,
        kind: "draft",
        tone: "neutral",
        title: label,
        detail: `Draft of ${formatInr(c.totalPaise)} has not been confirmed as filed.`,
        exposurePaise: c.totalPaise,
        href: `/claims/${c.id}`,
        action: "Review draft",
        days: Number.MAX_SAFE_INTEGER,
      });
    } else if (c.status === "disputed" && outstandingPaise(c) > 0) {
      items.push({
        id: `disputed-${c.id}`,
        kind: "disputed",
        tone: "violation",
        title: label,
        detail: `Disputed by the brand, ${formatInr(outstandingPaise(c))} unpaid.`,
        exposurePaise: outstandingPaise(c),
        href: `/claims/${c.id}`,
        action: "Open claim",
        days: Number.MAX_SAFE_INTEGER,
      });
    }
  }

  const stale = staleSentence(freshness);
  if (stale) {
    items.push({
      id: "stale-check",
      kind: "stale_check",
      tone: "check",
      title: "The last check is out of date",
      detail: `${stale} Check again before preparing claims.`,
      exposurePaise: 0,
      href: "/results",
      action: "Check again",
      days: Number.MAX_SAFE_INTEGER,
    });
  }

  if (review.lines > 0) {
    items.push({
      id: "discrepancy",
      kind: "discrepancy",
      tone: "violation",
      title: `${review.lines.toLocaleString("en-IN")} invoice ${review.lines === 1 ? "line needs" : "lines need"} review`,
      detail:
        review.excessPaise > 0
          ? `${formatInr(review.excessPaise)} was given beyond what the schemes allow. Brands will not pay it.`
          : "The discount given does not match the confirmed schemes.",
      exposurePaise: review.excessPaise,
      href: "/results",
      action: "Review lines",
      days: Number.MAX_SAFE_INTEGER,
    });
  }

  return items
    .sort((a, b) => TIER[a.kind] - TIER[b.kind] || a.days - b.days || b.exposurePaise - a.exposurePaise)
    .map((item) => ({ id: item.id, kind: item.kind, tone: item.tone, title: item.title, detail: item.detail, exposurePaise: item.exposurePaise, href: item.href, action: item.action }));
}

export type MonthRow = { period: string; claimedPaise: number; receivedPaise: number; claims: number };

// A month-by-month view of what was filed and what came back. Shown only when stored claims cover
// at least two months, because one month has nothing to be compared with.
export function monthlyComparison(claims: readonly Pick<AttentionClaim, "period" | "status" | "totalPaise" | "settledPaise">[]): MonthRow[] | null {
  const byMonth = new Map<string, MonthRow>();
  for (const c of claims) {
    if (c.status === "draft") continue;
    const row = byMonth.get(c.period) ?? { period: c.period, claimedPaise: 0, receivedPaise: 0, claims: 0 };
    row.claimedPaise += c.totalPaise;
    row.receivedPaise += c.settledPaise;
    row.claims++;
    byMonth.set(c.period, row);
  }
  if (byMonth.size < 2) return null;
  return [...byMonth.values()].sort((a, b) => b.period.localeCompare(a.period));
}
