import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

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
