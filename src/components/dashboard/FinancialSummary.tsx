import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Money } from "@/components/desk/Money";
import { formatCount, formatInr } from "@/lib/format";

export type FinancialSummaryProps = {
  notYetClaimedPaise: number;
  awaitingPaise: number;
  // Part of awaitingPaise, shown beneath it and never added to it.
  shortPaidPaise: number;
  disputedPaise: number;
  reviewLines: number;
  // Given beyond the schemes. A potential loss, not a receivable.
  excessPaise: number;
};

const cell = "group flex min-w-0 flex-col gap-1 p-5 no-underline transition-[background-color] duration-[140ms] hover:bg-surface-subtle sm:p-6";

// One connected panel for the three figures to act on, each linking to the records behind it.
export function FinancialSummary({ notYetClaimedPaise, awaitingPaise, shortPaidPaise, disputedPaise, reviewLines, excessPaise }: FinancialSummaryProps) {
  return (
    <section aria-label="Financial summary" className="panel overflow-hidden">
      <div className="grid divide-y divide-line md:grid-cols-[1.4fr_1fr_1fr] md:divide-x md:divide-y-0">
        <Link href="/claims" className={cell}>
          <span className="text-sm font-medium text-ink-secondary">Not yet claimed</span>
          <span className={`amount-primary ${notYetClaimedPaise > 0 ? "text-stamp" : "text-ink"}`}>{formatInr(notYetClaimedPaise)}</span>
          <span className="text-sm text-ink-secondary">
            {notYetClaimedPaise > 0 ? "Brands owe this for discounts you gave. No filed claim has it yet." : "Every claimable discount is in a filed claim."}
          </span>
          <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-stamp">
            Prepare claims <ArrowRight aria-hidden className="size-4" />
          </span>
        </Link>

        <Link href="/claims?status=awaiting" className={cell}>
          <span className="text-sm font-medium text-ink-secondary">Awaiting payment</span>
          <span className="amount-secondary text-ink">{formatInr(awaitingPaise)}</span>
          <span className="text-sm text-ink-secondary">
            {awaitingPaise === 0
              ? "No filed claim has an unpaid balance."
              : [shortPaidPaise > 0 ? `${formatInr(shortPaidPaise)} short paid` : null, disputedPaise > 0 ? `${formatInr(disputedPaise)} disputed` : null].filter(Boolean).join(" · ") || "Balance on filed claims."}
          </span>
        </Link>

        <Link href="/results" className={cell}>
          <span className="text-sm font-medium text-ink-secondary">Lines needing review</span>
          <span className={`amount-secondary ${reviewLines > 0 ? "text-violation" : "text-ink"}`}>{formatCount(reviewLines)}</span>
          <span className="text-sm text-ink-secondary">
            {reviewLines === 0 ? "Every discount matches a confirmed scheme." : `invoice ${reviewLines === 1 ? "line" : "lines"}. `}
            {excessPaise > 0 && (
              <>
                <Money paise={excessPaise} tone="violation" /> given beyond the schemes.
              </>
            )}
          </span>
        </Link>
      </div>
    </section>
  );
}
