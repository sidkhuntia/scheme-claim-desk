import { istDateOf } from "@/engine";

// The sample distributor's books close on the evening of 28 December 2026, and its claim
// deadlines are written against that date. A visitor judging the demo months later would
// otherwise see every sample deadline as passed, so the demo workspace, and only the demo
// workspace, reads "today" from this fixed date. Every commercial tenant uses the real IST date.
export const SAMPLE_TODAY = "2026-12-28";
export const SAMPLE_WORKSPACE_LABEL = "Sample workspace · As of 28 December 2026";

export function workspaceToday(isDemo: boolean, now: Date = new Date()): string {
  return isDemo ? SAMPLE_TODAY : istDateOf(now);
}
