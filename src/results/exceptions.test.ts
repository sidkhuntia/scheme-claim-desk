import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import type { DailyRow } from "./daily";
import { exceptionsCsv } from "./exceptions";

const row = (o: Partial<DailyRow>): DailyRow =>
  ({ voucherNo: "INV-1", lineNo: 1, retailer: "Sharma Stores", item: "Glucose Biscuit 200 g", quantity: 2, status: "Discount differs from the scheme", attention: true, text: "Too much.", expectedPaise: 5280, givenPaise: 7920, variancePaise: 2640, schemeCode: "SUN-DEC-SLAB", quote: null, page: null, alreadyStored: false, evidence: {} as DailyRow["evidence"], ...o }) as DailyRow;

describe("exceptionsCsv", () => {
  it("lists only lines that need attention, with plain rupee amounts", () => {
    const out = parseCsv(exceptionsCsv([row({}), row({ voucherNo: "INV-2", attention: false })]));
    expect(out).toHaveLength(2);
    expect(out[0][0]).toBe("Voucher");
    expect(out[1].slice(0, 9)).toEqual(["INV-1", "Sharma Stores", "Glucose Biscuit 200 g", "2", "Discount differs from the scheme", "SUN-DEC-SLAB", "79.20", "52.80", "26.40"]);
    expect(out[1][9]).toContain("billing system");
  });

  it("writes an under-given variance as a negative number", () => {
    expect(parseCsv(exceptionsCsv([row({ givenPaise: 0, expectedPaise: 15360, variancePaise: -15360 })]))[1][8]).toBe("-153.60");
  });

  it("quotes commas and neutralises spreadsheet formulas", () => {
    const out = parseCsv(exceptionsCsv([row({ retailer: "A, B & Co", item: "=HYPERLINK(1)" })]));
    expect(out[1][1]).toBe("A, B & Co");
    expect(out[1][2]).toBe("'=HYPERLINK(1)");
  });

  it("is just the header when nothing needs attention", () => {
    expect(parseCsv(exceptionsCsv([row({ attention: false })]))).toHaveLength(1);
  });
});
