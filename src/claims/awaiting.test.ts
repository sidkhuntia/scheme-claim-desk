import { describe, expect, it } from "vitest";
import { awaitingPayment, isAwaiting, outstandingPaise } from "./awaiting";

const claim = (status: Parameters<typeof awaitingPayment>[0][number]["status"], totalPaise: number, settledPaise = 0) => ({ status, totalPaise, settledPaise });

describe("awaitingPayment", () => {
  it("does not count a draft: it has not been sent to a brand", () => {
    expect(awaitingPayment([claim("draft", 100_000)]).awaitingPaise).toBe(0);
  });
  it("counts the whole of a filed claim", () => {
    expect(awaitingPayment([claim("filed", 100_000)])).toMatchObject({ awaitingPaise: 100_000, claims: 1, shortPaidPaise: 0 });
  });
  it("counts only the unpaid balance of a part paid claim, and reports it as short paid inside the total", () => {
    const a = awaitingPayment([claim("part_settled", 100_000, 60_000)]);
    expect(a.awaitingPaise).toBe(40_000);
    expect(a.shortPaidPaise).toBe(40_000);
  });
  it("does not count a claim paid in full", () => {
    expect(awaitingPayment([claim("settled", 100_000, 100_000)]).awaitingPaise).toBe(0);
  });
  it("counts the unpaid balance of a disputed claim, and reports it as disputed inside the total", () => {
    const a = awaitingPayment([claim("disputed", 50_000, 10_000)]);
    expect(a.awaitingPaise).toBe(40_000);
    expect(a.disputedPaise).toBe(40_000);
  });
  it("never double counts a short payment: awaiting is the sum of the balances, once", () => {
    const a = awaitingPayment([claim("filed", 200_000), claim("part_settled", 100_000, 70_000), claim("settled", 80_000, 80_000), claim("disputed", 30_000)]);
    expect(a.awaitingPaise).toBe(200_000 + 30_000 + 30_000);
    expect(a.shortPaidPaise).toBe(30_000);
    expect(a.shortPaidPaise + a.disputedPaise).toBeLessThanOrEqual(a.awaitingPaise);
  });
  it("treats an overpayment as no balance, not a negative one", () => {
    expect(outstandingPaise({ totalPaise: 100, settledPaise: 150 })).toBe(0);
    expect(awaitingPayment([claim("part_settled", 100, 150)]).claims).toBe(0);
  });
});

describe("isAwaiting", () => {
  it("agrees with the totals for every status", () => {
    const all = [claim("draft", 100), claim("filed", 100), claim("part_settled", 100, 40), claim("disputed", 100, 0), claim("settled", 100, 100), claim("filed", 100, 100)];
    expect(all.filter(isAwaiting)).toHaveLength(awaitingPayment(all).claims);
    expect(all.map(isAwaiting)).toEqual([false, true, true, true, false, false]);
  });
});
