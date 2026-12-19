"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ExternalLink, X } from "lucide-react";
import { Money } from "@/components/desk/Money";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import type { EvidenceView } from "./model";
import { restoreOpener } from "./opener";

const PILL: Record<EvidenceView["tone"], { tone: StatusTone; icon: StatusIcon }> = {
  ok: { tone: "ok", icon: "check" },
  check: { tone: "check", icon: "alert" },
  violation: { tone: "violation", icon: "alert" },
  neutral: { tone: "neutral", icon: "clock" },
};

// The 480px panel on the right (full screen on a phone) that shows how one invoice line was
// judged. It is open whenever it is rendered. On the review page the URL decides that, and closing it
// navigates to `closeHref`, the same page without the evidence parameter. That keeps every filter,
// the page number and the selection, makes Back close it, and lets a link open it directly.
export function EvidenceDrawer({ view, closeHref, onClose }: { view: EvidenceView; closeHref?: string; onClose?: () => void }) {
  const router = useRouter();
  const pill = PILL[view.tone];

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => {
        if (open) return;
        if (onClose) onClose();
        else if (closeHref) router.push(closeHref, { scroll: false });
      }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/35 duration-[200ms] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Content
          aria-describedby="evidence-reason"
          onCloseAutoFocus={(e) => {
            if (restoreOpener()) e.preventDefault();
          }}
          className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-sheet outline-none duration-[200ms] data-open:animate-in data-open:slide-in-from-right data-closed:animate-out data-closed:slide-out-to-right sm:w-[480px] sm:border-l sm:border-line"
        >
          <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0 space-y-1">
              <DialogPrimitive.Title className="section-title">{view.voucherNo}</DialogPrimitive.Title>
              <p className="text-sm text-ink-secondary">
                {view.retailer} · <span className="tabular">{formatDate(view.date)}</span>
              </p>
              <StatusPill tone={pill.tone} icon={pill.icon} label={view.statusLabel} />
            </div>
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Close evidence">
                <X aria-hidden className="size-5" />
              </Button>
            </DialogPrimitive.Close>
          </header>

          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            <p id="evidence-reason" className="text-sm text-ink">
              {view.reason}
            </p>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Figure label="Amount given" paise={view.givenPaise} />
              <Figure label="Allowed" paise={view.allowedPaise} />
              <Figure label="Difference" paise={view.differencePaise} signed />
              <Figure label="Claimable from brand" paise={view.claimablePaise} tone={view.claimablePaise > 0 ? "ok" : undefined} />
            </dl>

            <section aria-labelledby="ev-item" className="space-y-2 border-t border-line pt-4">
              <h3 id="ev-item" className="text-sm font-semibold text-ink">
                Item
              </h3>
              <p className="text-sm text-ink">
                {view.item} · <span className="tabular">Qty {view.quantity.toLocaleString("en-IN")}</span>
              </p>
            </section>

            <section aria-labelledby="ev-scheme" className="space-y-2 border-t border-line pt-4">
              <h3 id="ev-scheme" className="text-sm font-semibold text-ink">
                Scheme and calculation
              </h3>
              {view.scheme ? (
                <p className="text-sm text-ink">
                  {view.scheme.code} · confirmed version <span className="tabular">{view.scheme.version}</span>
                </p>
              ) : (
                <p className="text-sm text-ink-secondary">No scheme version applies to this line.</p>
              )}
              {view.formula.length > 0 && (
                <dl className="divide-y divide-line rounded-control border border-line">
                  {view.formula.map((step) => (
                    <div key={step.label} className="flex items-baseline justify-between gap-4 px-3 py-2 text-sm">
                      <dt className="text-ink-secondary">{step.label}</dt>
                      <dd className="tabular text-right font-medium text-ink">{step.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>

            <section aria-labelledby="ev-quote" className="space-y-2 border-t border-line pt-4">
              <h3 id="ev-quote" className="text-sm font-semibold text-ink">
                What the circular says
              </h3>
              {view.quote ? (
                <>
                  <blockquote className="rounded-control bg-surface-subtle px-3 py-3 font-serif text-[15px] leading-relaxed text-ink">
                    <span className="quote-verified whitespace-pre-wrap">{view.quote.text}</span>
                  </blockquote>
                  <p className="text-xs text-ink-faint">
                    Page <span className="tabular">{view.quote.page}</span> ·{" "}
                    {view.quote.source === "verified" ? "Wording matched in the circular" : "Entered or confirmed by a person"}
                  </p>
                  {view.sourceHref && (
                    <Link href={view.sourceHref} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-stamp no-underline hover:underline">
                      <ExternalLink aria-hidden className="size-4" />
                      View in the circular
                    </Link>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink-secondary">No quotation is stored for this line.</p>
              )}
            </section>

            {view.unavailable.length > 0 && (
              <section aria-labelledby="ev-missing" className="space-y-1.5 rounded-control border border-check/25 bg-check-tint px-3 py-3">
                <h3 id="ev-missing" className="text-sm font-semibold text-check">
                  Evidence not available
                </h3>
                <ul className="list-disc space-y-1 pl-5 text-sm text-check">
                  {view.unavailable.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Figure({ label, paise, signed, tone }: { label: string; paise: number; signed?: boolean; tone?: "ok" }) {
  return (
    <div>
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className="amount-secondary !text-xl">
        <Money paise={paise} signed={signed} tone={tone} />
      </dd>
    </div>
  );
}
