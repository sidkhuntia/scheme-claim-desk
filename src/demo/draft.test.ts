import { describe, expect, it } from "vitest";
import { toRule } from "@/intake/draft";
import { sampleSchemes } from "@/sample/schemes";
import { draftOf } from "./draft";

describe("the rule card of a sample rule", () => {
  for (const s of sampleSchemes.filter((x) => x.rule)) {
    it(`gives back ${s.schemeCode} when it is confirmed again`, () => {
      const back = toRule(draftOf(s.rule!));
      expect(back).toEqual({ ok: true, rule: s.rule });
    });
  }
});
