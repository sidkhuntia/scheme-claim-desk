import { describe, expect, it } from "vitest";
import { rupeesToPaise } from "./rupees";

describe("rupeesToPaise", () => {
  it.each([
    ["448.40", 44840],
    ["448.4", 44840],
    ["90", 9000],
    ["1,23,456.70", 12345670],
    ["₹ 1,000", 100000],
    ["Rs. 50.05", 5005],
    ["0.07", 7],
    ["0", 0],
  ])("reads %s", (text, paise) => expect(rupeesToPaise(text)).toBe(paise));

  it.each(["", "abc", "-5", "1.234", "1.2.3", "12e3", "1 2"])("rejects %j", (text) =>
    expect(rupeesToPaise(text)).toBeNull(),
  );
});
