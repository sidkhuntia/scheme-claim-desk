import type { ClaimStatus } from "./types";

export type Figures = {
  owed: number;
  claimed: number;
  settled: number;
  shortPaid: number;
  notYetClaimed: number;
};

export type FigureInput = {
  results: readonly { invoiceLineId: string; brandId: string; claimablePaise: number }[];
  // Lines that are in a claim that has been filed.
  filedLineIds: ReadonlySet<string>;
  claims: readonly { brandId: string; status: ClaimStatus; totalPaise: number; settledPaise: number }[];
};

const empty = (): Figures => ({ owed: 0, claimed: 0, settled: 0, shortPaid: 0, notYetClaimed: 0 });

// owed: what the schemes say the brands should pay for the discounts given.
// claimed: the total of claims that have been filed. A draft is not claimed yet.
// short paid: what a brand left unpaid on a claim it has paid in part or in full.
// not yet claimed: owed on lines that are not in a filed claim, the figure to act on.
export function figures({ results, filedLineIds, claims }: FigureInput): { total: Figures; byBrand: Map<string, Figures> } {
  const byBrand = new Map<string, Figures>();
  const of = (brandId: string) => {
    let f = byBrand.get(brandId);
    if (!f) byBrand.set(brandId, (f = empty()));
    return f;
  };

  for (const r of results) {
    if (r.claimablePaise <= 0) continue;
    const f = of(r.brandId);
    f.owed += r.claimablePaise;
    if (!filedLineIds.has(r.invoiceLineId)) f.notYetClaimed += r.claimablePaise;
  }
  for (const c of claims) {
    if (c.status === "draft") continue;
    const f = of(c.brandId);
    f.claimed += c.totalPaise;
    f.settled += c.settledPaise;
    if (c.status === "part_settled" || c.status === "settled") f.shortPaid += Math.max(0, c.totalPaise - c.settledPaise);
  }

  const total = empty();
  for (const f of byBrand.values()) for (const k of Object.keys(total) as (keyof Figures)[]) total[k] += f[k];
  return { total, byBrand };
}

// The status a claim takes when a brand's payment is recorded.
export function statusAfterPayment(totalPaise: number, paidPaise: number): ClaimStatus {
  if (paidPaise <= 0) return "filed";
  return paidPaise >= totalPaise ? "settled" : "part_settled";
}
