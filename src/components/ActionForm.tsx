"use client";

import { useActionState, type ComponentProps } from "react";
import { CircleX } from "lucide-react";

type State = { error?: string } | null;

// A form that posts to a server action and shows the error it returns beside the controls, so a
// mistake never costs the person what they typed.
export function ActionForm({
  action,
  children,
  ...props
}: { action: (prev: State, formData: FormData) => Promise<State> } & Omit<ComponentProps<"form">, "action">) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} {...props}>
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state?.error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-2.5 font-sans text-sm text-violation"
        >
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}
    </form>
  );
}
