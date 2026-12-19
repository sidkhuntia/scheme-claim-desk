import { Check } from "lucide-react";
import { IMPORT_STEPS, type StepState } from "@/imports/steps";

// Where the person is in bringing a file in. A list, with the current step marked for assistive
// technology as well as by colour.
export function Stepper({ step, steps = IMPORT_STEPS }: { step: StepState; steps?: readonly string[] }) {
  return (
    <ol aria-label="Import progress" className="flex flex-wrap gap-x-6 gap-y-2 font-sans text-sm">
      {steps.map((label, i) => {
        const complete = step.done || i < step.current;
        const current = !step.done && i === step.current;
        return (
          <li
            key={label}
            aria-current={current ? "step" : undefined}
            className={`flex items-center gap-2 ${current ? "font-semibold text-ink" : complete ? "text-ink" : "text-ink-secondary"}`}
          >
            <span
              aria-hidden
              className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                complete ? "border-ok bg-ok-tint text-ok" : current ? "border-stamp bg-stamp text-white" : "border-line-strong text-ink-secondary"
              }`}
            >
              {complete ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span>{label}</span>
            <span className="sr-only">{complete ? " (done)" : current ? " (current)" : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
