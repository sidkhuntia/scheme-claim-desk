"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { RotateCcw } from "lucide-react";
import { resetDemoAction } from "@/app/demo/actions";

const row =
  "flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-control px-2 font-sans text-sm font-medium text-ink-secondary transition-[color,background-color] duration-[140ms] ease-[var(--ease-out)] hover:bg-surface-subtle hover:text-ink disabled:cursor-wait disabled:opacity-60";

function ConfirmRow({ onCancel }: { onCancel: () => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="space-y-1 px-0.5">
      <p className="px-2 font-sans text-xs text-ink-secondary">Put your sample back as it was? Your changes are lost. Nobody else&apos;s sample is touched.</p>
      <div className="flex gap-1.5 px-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-control bg-stamp px-2 font-sans text-xs font-semibold text-sheet transition-[background-color] duration-[140ms] hover:bg-stamp-hover disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "Resetting" : "Reset now"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onCancel}
          className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-control border border-line-strong bg-sheet px-2 font-sans text-xs font-semibold text-ink transition-[background-color] duration-[140ms] hover:bg-surface-subtle disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// Puts this browser's own sample distributor back to where the walkthrough starts. Asks once, because it throws
// away anything built in the sample, and cannot be clicked twice while it runs.
export function ResetDemoButton() {
  const [asking, setAsking] = useState(false);
  return (
    <form action={resetDemoAction}>
      {asking ? (
        <ConfirmRow onCancel={() => setAsking(false)} />
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={row}>
          <RotateCcw aria-hidden className="size-[18px] shrink-0 text-ink-faint" />
          <span>Reset sample data</span>
        </button>
      )}
    </form>
  );
}
