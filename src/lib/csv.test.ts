import { describe, expect, it } from "vitest";
import { csvCell, guardFormula, parseCsv, toCsv } from "./csv";

describe("parseCsv", () => {
  it("reads plain rows", () => {
    expect(parseCsv("a,b,c\n1,2,3\n")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
  });

  it("reads quotes, doubled quotes and commas and line breaks inside quotes", () => {
    expect(parseCsv('name,note\n"Sharma, Stores","say ""hi""\nthere"\n')).toEqual([
      ["name", "note"],
      ["Sharma, Stores", 'say "hi"\nthere'],
    ]);
  });

  it("handles CRLF, a BOM, a missing final newline and blank lines", () => {
    expect(parseCsv("﻿a,b\r\n\r\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("keeps empty cells", () => {
    expect(parseCsv("a,,c\n,,\n1,,")).toEqual([["a", "", "c"], ["1", "", ""]]);
  });

  it("returns nothing for empty input", () => {
    expect(parseCsv("")).toEqual([]);
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and line breaks and ends rows with CRLF", () => {
    const out = toCsv([["a", 'say "hi"', "x,y", "l1\nl2"], [1, 2.5, "", null]]);
    expect(out).toBe('a,"say ""hi""","x,y","l1\nl2"\r\n1,2.5,,\r\n');
    expect(parseCsv(out)).toEqual([["a", 'say "hi"', "x,y", "l1\nl2"], ["1", "2.5", "", ""]]);
  });

  it("can end rows with a bare line feed", () => {
    expect(toCsv([["a"], ["b"]], "\n")).toBe("a\nb\n");
  });
});

describe("formula guard", () => {
  const dangerous = [
    "=1+1",
    "=HYPERLINK(\"http://evil\",\"x\")",
    "+SUM(A1)",
    "-2+3",
    "@SUM(A1)",
    "\t=1+1",
    "\r=1+1",
    "  =1+1",
    " +cmd|' /C calc'!A0",
    "-1e5",
    "+91 98765 43210",
  ];

  it.each(dangerous)("keeps %j as text", (value) => {
    expect(guardFormula(value)).toBe(`'${value}`);
    const parsed = parseCsv(toCsv([[value]]))[0][0];
    expect(parsed).toBe(`'${value}`);
    expect(/^[=+\-@\t\r]/.test(parsed)).toBe(false);
  });

  it("guards a dangerous header and a cell that also needs quoting", () => {
    expect(parseCsv(toCsv([["=evil", "-a,b"]]))).toEqual([["'=evil", "'-a,b"]]);
  });

  it("leaves ordinary text and plain amounts alone", () => {
    for (const ok of ["Sharma Stores", "INV-1", "A = B", "x+y", "10-12-2026", "79.20", "-153.60", "0", "", "'quoted"]) {
      expect(guardFormula(ok)).toBe(ok);
    }
  });

  it("writes numbers, null and undefined as they are", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(0.5)).toBe("0.5");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
});
