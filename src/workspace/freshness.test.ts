import { describe, expect, it } from "vitest";
import { evaluationFreshness, staleSentence } from "./freshness";

const run = { createdAt: "2026-12-27T10:00:00Z", lineCount: 100 };
const base = { run, currentLineCount: 100, latestImportAt: "2026-12-26T09:00:00Z", latestRuleConfirmedAt: "2026-12-20T09:00:00Z" };

describe("evaluationFreshness", () => {
  it("is none before any check", () => {
    expect(evaluationFreshness({ ...base, run: null })).toEqual({ state: "none" });
  });
  it("is fresh when nothing changed after the check", () => {
    expect(evaluationFreshness(base)).toEqual({ state: "fresh" });
  });
  it("goes stale after a later import", () => {
    expect(evaluationFreshness({ ...base, latestImportAt: "2026-12-28T08:00:00Z", currentLineCount: 106 })).toEqual({
      state: "stale",
      reasons: ["register_imported", "lines_changed"],
    });
  });
  it("goes stale when a scheme is confirmed after the check", () => {
    const f = evaluationFreshness({ ...base, latestRuleConfirmedAt: "2026-12-28T00:00:00Z" });
    expect(f).toEqual({ state: "stale", reasons: ["scheme_confirmed"] });
    expect(staleSentence(f)).toMatch(/scheme/);
  });
  it("catches a changed line count even when no import is recorded", () => {
    expect(evaluationFreshness({ ...base, currentLineCount: 99, latestImportAt: null })).toEqual({ state: "stale", reasons: ["lines_changed"] });
  });
  it("is fresh again once the check is rerun after the change", () => {
    const rerun = { createdAt: "2026-12-28T12:00:00Z", lineCount: 106 };
    expect(evaluationFreshness({ run: rerun, currentLineCount: 106, latestImportAt: "2026-12-28T08:00:00Z", latestRuleConfirmedAt: "2026-12-20T09:00:00Z" })).toEqual({ state: "fresh" });
  });
  it("returns no sentence for a fresh check", () => {
    expect(staleSentence({ state: "fresh" })).toBeNull();
  });
});
