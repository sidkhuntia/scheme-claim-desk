// Is the last check still true of the data? A check is a snapshot: it goes stale when anything it
// read has changed since. Decided only from stored facts, never from a flag set in a session.
export type FreshnessFacts = {
  run: { createdAt: string; lineCount: number } | null;
  // Invoice lines stored now.
  currentLineCount: number;
  // When the newest register import was saved, and when a scheme version was last confirmed.
  latestImportAt: string | null;
  latestRuleConfirmedAt: string | null;
};

export type StaleReason = "register_imported" | "lines_changed" | "scheme_confirmed";
export type Freshness = { state: "none" } | { state: "fresh" } | { state: "stale"; reasons: StaleReason[] };

const after = (a: string | null, b: string) => a !== null && Date.parse(a) > Date.parse(b);

export function evaluationFreshness(f: FreshnessFacts): Freshness {
  if (!f.run) return { state: "none" };
  const reasons: StaleReason[] = [];
  if (after(f.latestImportAt, f.run.createdAt)) reasons.push("register_imported");
  if (f.currentLineCount !== f.run.lineCount) reasons.push("lines_changed");
  if (after(f.latestRuleConfirmedAt, f.run.createdAt)) reasons.push("scheme_confirmed");
  return reasons.length === 0 ? { state: "fresh" } : { state: "stale", reasons };
}

export const STALE_TEXT: Record<StaleReason, string> = {
  register_imported: "Invoices were imported after the last check.",
  lines_changed: "The number of stored invoice lines no longer matches the last check.",
  scheme_confirmed: "A scheme was confirmed or revised after the last check.",
};

export const staleSentence = (f: Freshness): string | null => (f.state === "stale" ? f.reasons.map((r) => STALE_TEXT[r]).join(" ") : null);
