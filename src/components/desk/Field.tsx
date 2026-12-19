import type { ReactNode } from "react";
import { cn } from "cn";
import { errorClass, hintClass, labelClass } from "@/components/field-styles";

// A labelled field with its hint and error beside it. Pass the same `id` to the control and set
// aria-describedby on it to `${id}-hint` / `${id}-error` so a screen reader reads them with it.
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className={`${labelClass} block`}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className={hintClass}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
