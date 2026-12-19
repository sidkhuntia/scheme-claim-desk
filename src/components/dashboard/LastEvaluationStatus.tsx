import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { RunCheckButton } from "@/components/RunCheckButton";
import { formatCount, formatDate } from "@/lib/format";
import { istDateOf } from "@/engine";
import { staleSentence, type Freshness } from "@/workspace/freshness";

// When the invoices were last checked and whether that check still describes the stored data.
export function LastEvaluationStatus({ run, freshness }: { run: { createdAt: string; lineCount: number } | null; freshness: Freshness }) {
  if (!run) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-secondary">
        <Info aria-hidden className="size-4 shrink-0" />
        No check has been run yet.
      </p>
    );
  }
  const when = formatDate(istDateOf(run.createdAt));
  if (freshness.state === "stale") {
    return (
      <div role="status" className="flex flex-col gap-2 rounded-control border border-check/25 bg-check-tint px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-sm text-check">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            Last checked {formatCount(run.lineCount)} lines on {when}. {staleSentence(freshness)}
          </span>
        </p>
        <RunCheckButton label="Check again" />
      </div>
    );
  }
  return (
    <p className="flex items-center gap-2 text-sm text-ink-secondary">
      <CheckCircle2 aria-hidden className="size-4 shrink-0 text-ok" />
      <span>
        Last check {when}: <span className="tabular">{formatCount(run.lineCount)}</span> invoice lines, up to date.
      </span>
    </p>
  );
}
