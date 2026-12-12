"use client";

import { useActionState } from "react";
import { CheckCircle2, CircleX, FileStack } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/format";
import { buildClaimsAction, type BuildState } from "./actions";

export function BuildClaimsForm({ label }: { label: string }) {
  const [state, run, pending] = useActionState<BuildState, FormData>(buildClaimsAction, null);

  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>
        <FileStack aria-hidden className="size-4" />
        {pending ? "Building claims" : label}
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

      {state?.built && (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-control border border-ok/25 bg-ok-tint px-3 py-1.5 font-sans text-sm text-ok"
        >
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
          <span className="tabular">
            {state.built.claims === 0
              ? "Nothing new to claim."
              : `${state.built.claims} draft ${state.built.claims === 1 ? "claim" : "claims"}, ${state.built.lines.toLocaleString("en-IN")} lines, ${formatInr(state.built.totalPaise)}.`}
            {state.built.supplements > 0 && ` ${state.built.supplements} of them add to a month you already filed.`}
          </span>
        </p>
      )}
    </form>
  );
}
