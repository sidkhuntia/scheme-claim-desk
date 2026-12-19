import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Onboarding } from "@/workspace/onboarding";

// The setup path for a new distributor. Progress comes from stored records, so it is the same
// after signing out and in, and the one button always goes to the next step still open.
export function OnboardingChecklist({ onboarding }: { onboarding: Onboarding }) {
  return (
    <section aria-labelledby="setup-title" className="panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 id="setup-title" className="section-title">
            Set up your workspace
          </h2>
          <p className="text-sm text-ink-secondary">
            <span className="tabular">{onboarding.doneCount} of {onboarding.steps.length}</span> steps done. Each step is saved as you complete it.
          </p>
        </div>
        {onboarding.next && (
          <Button asChild size="lg" className="md:h-[38px]">
            <Link href={onboarding.next.href}>{onboarding.next.action}</Link>
          </Button>
        )}
      </div>
      <ol className="divide-y divide-line">
        {onboarding.steps.map((step) => {
          const current = onboarding.next?.key === step.key;
          return (
            <li key={step.key} className={`flex items-start gap-3 px-5 py-3 sm:px-6 ${current ? "bg-stamp-tint" : ""}`} aria-current={current ? "step" : undefined}>
              {step.done ? <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" /> : <Circle aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-faint" />}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">
                  {step.title}
                  <span className="sr-only">{step.done ? " (done)" : current ? " (next)" : " (not done)"}</span>
                </p>
                <p className="text-sm text-ink-secondary">{step.hint}</p>
              </div>
              {!step.done && !current && (
                <Link href={step.href} className="shrink-0 text-sm font-semibold text-stamp no-underline hover:underline">
                  {step.action}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
