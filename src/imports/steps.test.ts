import { describe, expect, it } from "vitest";
import { importStep, type StepFacts } from "./steps";

const base: StepFacts = { checked: true, mappingProblem: false, needsFixing: false, ready: true, imported: false };

describe("importStep", () => {
  it("starts at upload until a file has been checked", () => {
    expect(importStep({ ...base, checked: false })).toEqual({ current: 0, done: false });
  });
  it("asks for columns when a required one is unmatched, even if other things are wrong too", () => {
    expect(importStep({ ...base, mappingProblem: true, needsFixing: true, ready: false }).current).toBe(1);
  });
  it("validates while rows need fixing or the file is not ready", () => {
    expect(importStep({ ...base, needsFixing: true }).current).toBe(2);
    expect(importStep({ ...base, ready: false }).current).toBe(2);
  });
  it("confirms only when everything is ready", () => {
    expect(importStep(base)).toEqual({ current: 3, done: false });
  });
  it("is done only after the import saved", () => {
    expect(importStep({ ...base, imported: true })).toEqual({ current: 3, done: true });
  });
});
