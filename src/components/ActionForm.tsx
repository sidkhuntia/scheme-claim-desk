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
        <p role="alert" className="mt-3 flex gap-2 font-sans text-sm text-violation">
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </p>
      )}
    </form>
  );
}
