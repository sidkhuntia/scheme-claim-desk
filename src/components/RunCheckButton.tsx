"use client";

import { useActionState } from "react";
import { CheckCircle2, CircleX, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { runCheck, type RunState } from "@/app/(workspace)/results/actions";

export function RunCheckButton({ label }: { label: string }) {
  const [state, run, pending] = useActionState<RunState, FormData>(runCheck, null);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>
        <Play aria-hidden className="size-4" />
        {pending ? "Checking invoices" : label}
      </Button>
      {state?.error && (
        <p
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-control border border-violation/25 bg-violation-tint px-3 py-1.5 font-sans text-sm text-violation"
        >
          <CircleX aria-hidden className="size-4 shrink-0" />
          <span>{state.error}</span>
        </p>
      )}
      {state?.done && (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-control border border-ok/25 bg-ok-tint px-3 py-1.5 font-sans text-sm text-ok"
        >
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
          <span className="tabular">
            Checked {state.done.lines.toLocaleString("en-IN")} lines against {state.done.rules}{" "}
            {state.done.rules === 1 ? "scheme" : "schemes"}.
          </span>
        </p>
      )}
    </form>
  );
}
