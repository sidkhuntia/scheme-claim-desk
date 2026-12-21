"use client";

import { useId, useState } from "react";
import { ChevronDown, FileText } from "lucide-react";
import { cn } from "cn";
import { StatusPill } from "@/components/desk/StatusPill";
import type { LandingScenario } from "@/sample/landing";

// The sample invoice beside the headline. Every figure is the engine's, passed in as plain data.
// The circular wording is one click away so the first screen stays short.
export function HeroInvoice({ scenario }: { scenario: LandingScenario }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const flagged = scenario.tone === "violation";

  return (
    <figure className="m-0 overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]">
      <div className="flex items-start justify-between gap-4 px-3.5 pt-5 sm:px-6">
        <div className="min-w-0">
          <p className="font-sans text-base font-semibold text-ink">{scenario.retailer}</p>
          <p className="mt-0.5 font-sans text-sm text-ink-muted tabular">
            {scenario.voucherNo} · {scenario.date} · {scenario.item}
          </p>
        </div>
        <StatusPill tone={scenario.tone} icon={flagged ? "error" : "check"} label={scenario.statusLabel} />
      </div>

      <dl className="mt-5 grid grid-cols-3 border-y border-line">
        <Figure label="Given" value={scenario.given} />
        <Figure label="Allowed" value={scenario.allowed} divided />
        <Figure label="Excess" value={scenario.difference} tone={flagged ? "violation" : "ok"} divided />
      </dl>

      <div className="px-3.5 py-4 sm:px-6">
        <p className="font-sans text-sm leading-relaxed text-ink">{scenario.explanation}</p>

        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="mt-3 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-control font-sans text-sm font-semibold text-stamp transition-colors duration-[160ms] ease-[var(--ease-out)] hover:text-stamp-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp"
        >
          {open ? "Hide the circular wording" : "Show the circular wording"}
          <ChevronDown
            aria-hidden
            className={cn("size-4 transition-transform duration-[160ms] ease-[var(--ease-out)] motion-reduce:transition-none", open && "rotate-180")}
          />
        </button>

        <div id={panelId} hidden={!open} className="mt-3">
          <p className="flex items-center gap-2 font-sans text-sm text-ink-muted">
            <FileText aria-hidden className="size-4 shrink-0 text-stamp" />
            <span className="min-w-0 truncate">
              {scenario.scheme} · {scenario.circularFile} · page {scenario.page}
            </span>
          </p>
          <blockquote className="mt-2 rounded-control bg-surface-subtle px-4 py-3 font-serif text-base leading-relaxed text-ink">
            <mark className="quote-verified bg-transparent text-ink">{scenario.quote}</mark>
          </blockquote>
        </div>
      </div>
    </figure>
  );
}

function Figure({
  label,
  value,
  tone,
  divided,
}: {
  label: string;
  value: string;
  tone?: "violation" | "ok";
  divided?: boolean;
}) {
  return (
    <div className={cn("min-w-0 px-3.5 py-4 sm:px-6", divided && "border-l border-line")}>
      <dt className="font-sans text-sm text-ink-muted">{label}</dt>
      <dd
        className={cn(
          "mt-1 font-sans text-[1.25rem] leading-8 font-semibold sm:text-2xl tabular whitespace-nowrap",
          tone === "violation" ? "text-violation" : tone === "ok" ? "text-ok" : "text-ink",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
