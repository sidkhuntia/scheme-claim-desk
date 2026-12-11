import { formatMonth } from "@/lib/format";

export const CLAIM_STATUSES = ["draft", "filed", "part_settled", "settled", "disputed"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const STATUS_TEXT: Record<ClaimStatus, string> = {
  draft: "Draft",
  filed: "Filed",
  part_settled: "Part paid",
  settled: "Paid in full",
  disputed: "Disputed",
};

// Dec 2026, or Nov 2026 (supplement) for a later claim of a month that was already filed.
export const monthLabel = (period: string, part: number) => `${formatMonth(period)}${part > 1 ? ` (supplement${part > 2 ? ` ${part - 1}` : ""})` : ""}`;
