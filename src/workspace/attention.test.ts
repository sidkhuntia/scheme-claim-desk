import { describe, expect, it } from "vitest";
import { buildAttention, monthlyComparison, type AttentionClaim } from "./attention";

const claim = (o: Partial<AttentionClaim> & { id: string }): AttentionClaim => ({
  schemeCode: "SUN-DEC",
  period: "2026-12",
  part: 1,
  status: "draft",
  deadline: null,
  totalPaise: 100_000,
  settledPaise: 0,
  ...o,
});
const base = { today: "2026-12-28", review: { lines: 0, excessPaise: 0 }, freshness: { state: "fresh" } as const };

describe("buildAttention", () => {
  it("is empty when nothing needs doing", () => {
    expect(buildAttention({ ...base, claims: [] })).toEqual([]);
  });

  it("puts a passed deadline before a near one, a stale check, a discrepancy, a dispute and a draft", () => {
    const items = buildAttention({
      today: "2026-12-28",
      claims: [
        claim({ id: "draft", deadline: "2027-06-30" }),
        claim({ id: "disputed", status: "disputed", totalPaise: 80_000 }),
        claim({ id: "soon", deadline: "2027-01-05", period: "2026-11" }),
        claim({ id: "late", deadline: "2026-12-20", period: "2026-10" }),
      ],
      review: { lines: 4, excessPaise: 5_000 },
      freshness: { state: "stale", reasons: ["register_imported"] },
    });
    expect(items.map((i) => i.kind)).toEqual(["deadline_passed", "deadline_soon", "stale_check", "discrepancy", "disputed", "draft"]);
  });

  it("orders deadlines by how near they are, then by amount", () => {
    const items = buildAttention({
      ...base,
      claims: [
        claim({ id: "a", deadline: "2027-01-08", totalPaise: 900_000 }),
        claim({ id: "b", deadline: "2027-01-02", totalPaise: 10_000 }),
        claim({ id: "c", deadline: "2027-01-02", totalPaise: 70_000 }),
      ],
    });
    expect(items.map((i) => i.id)).toEqual(["deadline-c", "deadline-b", "deadline-a"]);
  });

  it("orders passed deadlines by the larger amount at stake when equally late", () => {
    const items = buildAttention({
      ...base,
      claims: [claim({ id: "a", deadline: "2026-12-20", totalPaise: 1 }), claim({ id: "b", deadline: "2026-12-20", totalPaise: 9 })],
    });
    expect(items.map((i) => i.id)).toEqual(["deadline-b", "deadline-a"]);
  });

  it("counts lines, not invoices, and states the excess apart from any receivable", () => {
    const [item] = buildAttention({ ...base, claims: [], review: { lines: 1, excessPaise: 2640 } });
    expect(item.title).toBe("1 invoice line needs review");
    expect(item.detail).toContain("₹26.40");
    expect(item.exposurePaise).toBe(2640);
  });

  it("does not flag a filed or settled claim even when its date has passed", () => {
    expect(buildAttention({ ...base, claims: [claim({ id: "f", status: "filed", deadline: "2026-01-01" }), claim({ id: "s", status: "settled", deadline: "2026-01-01", settledPaise: 100_000 })] })).toEqual([]);
  });

  it("does not flag a disputed claim with nothing unpaid", () => {
    expect(buildAttention({ ...base, claims: [claim({ id: "d", status: "disputed", settledPaise: 100_000 })] })).toEqual([]);
  });

  it("explains a stale check in words and links to the check", () => {
    const [item] = buildAttention({ ...base, claims: [], freshness: { state: "stale", reasons: ["scheme_confirmed"] } });
    expect(item.kind).toBe("stale_check");
    expect(item.detail).toMatch(/scheme/i);
    expect(item.href).toBe("/results");
  });
});

describe("monthlyComparison", () => {
  const filed = (period: string, totalPaise: number, settledPaise: number) => ({ period, status: "filed" as const, totalPaise, settledPaise });
  it("is hidden with fewer than two months of filed claims", () => {
    expect(monthlyComparison([])).toBeNull();
    expect(monthlyComparison([filed("2026-11", 100, 50), filed("2026-11", 200, 0)])).toBeNull();
  });
  it("ignores drafts when counting months", () => {
    expect(monthlyComparison([filed("2026-11", 100, 50), { period: "2026-12", status: "draft", totalPaise: 9, settledPaise: 0 }])).toBeNull();
  });
  it("sums each month and lists the newest first", () => {
    expect(monthlyComparison([filed("2026-10", 100, 100), filed("2026-11", 200, 50), filed("2026-11", 100, 0)])).toEqual([
      { period: "2026-11", claimedPaise: 300, receivedPaise: 50, claims: 2 },
      { period: "2026-10", claimedPaise: 100, receivedPaise: 100, claims: 1 },
    ]);
  });
});
