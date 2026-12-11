import { describe, expect, it } from "vitest";
import { inWindow, isIstDate, istDateOf, monthOf } from "./dates";

describe("istDateOf", () => {
  it("moves an evening UTC instant to the next IST day", () => {
    expect(istDateOf("2026-12-31T18:29:59Z")).toBe("2026-12-31");
    expect(istDateOf("2026-12-31T18:30:00Z")).toBe("2027-01-01");
  });

  it("rejects a bad timestamp", () => {
    expect(() => istDateOf("not a date")).toThrow(RangeError);
  });
});

describe("isIstDate", () => {
  it("accepts real calendar dates only", () => {
    expect(isIstDate("2028-02-29")).toBe(true);
    expect(isIstDate("2027-02-29")).toBe(false);
    expect(isIstDate("2026-13-01")).toBe(false);
    expect(isIstDate("1 Dec 2026")).toBe(false);
  });
});

describe("inWindow", () => {
  it("includes the first and the last day", () => {
    expect(inWindow("2026-12-01", "2026-12-01", "2026-12-31")).toBe(true);
    expect(inWindow("2026-12-31", "2026-12-01", "2026-12-31")).toBe(true);
    expect(inWindow("2026-11-30", "2026-12-01", "2026-12-31")).toBe(false);
    expect(inWindow("2027-01-01", "2026-12-01", "2026-12-31")).toBe(false);
  });

  it("puts an invoice made just after IST midnight on the new day", () => {
    const invoiceDate = istDateOf("2026-12-31T19:00:00Z");
    expect(monthOf(invoiceDate)).toBe("2027-01");
    expect(inWindow(invoiceDate, "2026-12-01", "2026-12-31")).toBe(false);
  });
});
