import { describe, expect, it } from "vitest";
import { deriveOnboarding } from "./onboarding";

const base = { skuCount: 0, confirmedSchemeCount: 0, invoiceLineCount: 0, hasRun: false, claimCount: 0 };

describe("deriveOnboarding", () => {
  it("starts with only the workspace done, and points at the catalogue", () => {
    const o = deriveOnboarding(base);
    expect(o.doneCount).toBe(1);
    expect(o.next?.key).toBe("catalogue");
    expect(o.next?.href).toBe("/catalogue");
    expect(o.complete).toBe(false);
  });
  it("lists the steps in the order a new distributor must do them", () => {
    expect(deriveOnboarding(base).steps.map((s) => s.key)).toEqual(["workspace", "catalogue", "circular", "register", "evaluation", "claim"]);
  });
  it("resumes at the first incomplete step, derived from stored facts", () => {
    expect(deriveOnboarding({ ...base, skuCount: 60 }).next?.key).toBe("circular");
    expect(deriveOnboarding({ ...base, skuCount: 60, confirmedSchemeCount: 2 }).next?.key).toBe("register");
    expect(deriveOnboarding({ ...base, skuCount: 60, confirmedSchemeCount: 2, invoiceLineCount: 10 }).next?.key).toBe("evaluation");
    expect(deriveOnboarding({ ...base, skuCount: 60, confirmedSchemeCount: 2, invoiceLineCount: 10, hasRun: true }).next?.key).toBe("claim");
  });
  it("is complete once a claim exists", () => {
    const o = deriveOnboarding({ skuCount: 1, confirmedSchemeCount: 1, invoiceLineCount: 1, hasRun: true, claimCount: 1 });
    expect(o.complete).toBe(true);
    expect(o.next).toBeNull();
  });
  it("does not skip over an earlier gap: a later fact does not complete an earlier step", () => {
    const o = deriveOnboarding({ ...base, invoiceLineCount: 5 });
    expect(o.steps.find((s) => s.key === "catalogue")?.done).toBe(false);
    expect(o.next?.key).toBe("catalogue");
  });
});
