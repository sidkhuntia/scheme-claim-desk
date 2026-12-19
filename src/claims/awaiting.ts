import type { ClaimStatus } from "./types";

export type ReceivableClaim = { status: ClaimStatus; totalPaise: number; settledPaise: number };

// Which claim statuses still have money to come from a brand:
//   draft         no. Nothing has been sent to the brand, so nothing is awaited. Drafts are counted
//                 under "not yet claimed", never here.
//   filed         yes, the whole claim.
//   part_settled  yes, only what the brand has not yet paid.
//   disputed      yes, what is unpaid. The brand is contesting it, so it is also reported separately.
//   settled       no. Paid in full.
// A short payment is the unpaid balance of a part-paid claim. It is already inside "awaiting
// payment", so it is reported as a part of it and never added on top.
export const AWAITING_STATUSES: readonly ClaimStatus[] = ["filed", "part_settled", "disputed"];

export type Awaiting = {
  // Unpaid balance across every claim that has been sent to a brand and is not paid in full.
  awaitingPaise: number;
  // Part of awaitingPaise: unpaid balance of claims a brand has paid in part.
  shortPaidPaise: number;
  // Part of awaitingPaise: unpaid balance of claims a brand is disputing.
  disputedPaise: number;
  claims: number;
};

// The balance still to come on one claim. Never below zero, so an overpayment cannot hide a shortfall elsewhere.
export const outstandingPaise = (c: Pick<ReceivableClaim, "totalPaise" | "settledPaise">) => Math.max(0, c.totalPaise - c.settledPaise);

export function awaitingPayment(claims: readonly ReceivableClaim[]): Awaiting {
  const out: Awaiting = { awaitingPaise: 0, shortPaidPaise: 0, disputedPaise: 0, claims: 0 };
  for (const c of claims) {
    if (!AWAITING_STATUSES.includes(c.status)) continue;
    const open = outstandingPaise(c);
    if (open === 0) continue;
    out.awaitingPaise += open;
    out.claims++;
    if (c.status === "part_settled") out.shortPaidPaise += open;
    if (c.status === "disputed") out.disputedPaise += open;
  }
  return out;
}

// True when a claim still has money to come from a brand. The same rule the totals use.
export const isAwaiting = (c: ReceivableClaim): boolean => AWAITING_STATUSES.includes(c.status) && outstandingPaise(c) > 0;
