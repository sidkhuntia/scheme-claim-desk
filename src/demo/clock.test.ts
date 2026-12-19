import { describe, expect, it } from "vitest";
import { SAMPLE_TODAY, workspaceToday } from "./clock";

describe("workspaceToday", () => {
  it("is fixed for the demo workspace, whatever the real date", () => {
    expect(workspaceToday(true, new Date("2027-03-05T10:00:00Z"))).toBe(SAMPLE_TODAY);
  });
  it("is the real IST date for a commercial tenant", () => {
    // 20:00 UTC on 4 March is already 5 March in India.
    expect(workspaceToday(false, new Date("2027-03-04T20:00:00Z"))).toBe("2027-03-05");
  });
});
