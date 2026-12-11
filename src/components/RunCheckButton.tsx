"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { runCheck, type RunState } from "@/app/results/actions";

export function RunCheckButton({ label }: { label: string }) {
  const [state, run, pending] = useActionState<RunState, FormData>(runCheck, null);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>
        {pending ? "Checking invoices" : label}
      </Button>
      {state?.error && (
        <p role="alert" className="font-sans text-violation">
          {state.error}
        </p>
      )}
      {state?.done && (
        <p role="status" className="font-sans text-ok">
          Checked {state.done.lines.toLocaleString("en-IN")} lines against {state.done.rules} schemes.
        </p>
      )}
    </form>
  );
}
