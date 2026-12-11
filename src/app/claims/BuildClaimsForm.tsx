"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/format";
import { buildClaimsAction, type BuildState } from "./actions";

export function BuildClaimsForm({ label }: { label: string }) {
  const [state, run, pending] = useActionState<BuildState, FormData>(buildClaimsAction, null);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>
        {pending ? "Building claims" : label}
      </Button>
      {state?.error && (
        <p role="alert" className="font-sans text-violation">
          {state.error}
        </p>
      )}
      {state?.built && (
        <p role="status" className="font-sans text-ok">
          {state.built.claims === 0
            ? "Nothing new to claim."
            : `${state.built.claims} draft claims, ${state.built.lines.toLocaleString("en-IN")} lines, ${formatInr(state.built.totalPaise)}.`}
          {state.built.supplements > 0 && ` ${state.built.supplements} of them add to a month you already filed.`}
        </p>
      )}
    </form>
  );
}
