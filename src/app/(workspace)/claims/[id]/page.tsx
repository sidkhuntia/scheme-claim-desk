import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronDown, Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadClaim, loadSupportLines, loadVersionInfo } from "@/claims/store";
import { retailerTotals } from "@/claims/support";
import { monthLabel, STATUS_TEXT, type ClaimStatus } from "@/claims/types";
import { ActionForm } from "@/components/ActionForm";
import { PageHeader } from "@/components/desk/PageHeader";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { controlClass, labelClass } from "@/components/field-styles";
import { Button, buttonVariants } from "@/components/ui/button";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { disputeClaim, fileClaim, payClaim } from "../actions";

export const metadata: Metadata = { title: "Claim | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

function claimStatusMeta(status: ClaimStatus): { tone: StatusTone; icon: StatusIcon } {
  switch (status) {
    case "draft":
      return { tone: "neutral", icon: "clock" };
    case "filed":
      return { tone: "stamp", icon: "check" };
    case "part_settled":
      return { tone: "check", icon: "alert" };
    case "settled":
      return { tone: "ok", icon: "check" };
    case "disputed":
      return { tone: "violation", icon: "error" };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireTenant();
  const db = await userClient();
  const claim = await loadClaim(db, id);
  if (!claim) notFound();

  const [versions, lines] = await Promise.all([loadVersionInfo(db), loadSupportLines(db, id)]);
  const v = versions.get(claim.ruleVersionId);
  const state = deadlineState(claim.deadline, claim.status, istDateOf(new Date()));
  const note = deadlineText(state);
  const retailers = retailerTotals(lines);
  const byRetailer = Map.groupBy(lines, (l) => l.retailer);
  const quotes = [
    ...new Map(lines.filter((l) => l.clauseQuote).map((l) => [`${l.clausePage}|${l.clauseQuote}`, l])).values(),
  ];
  const invoiceCount = new Set(lines.map((l) => l.voucherNo)).size;
  const shortPaidPaise =
    claim.status !== "settled" && claim.settledPaise > 0 ? Math.max(0, claim.totalPaise - claim.settledPaise) : 0;

  const badge = claimStatusMeta(claim.status);
  const titlePrefix = [v?.brandName, v?.schemeCode].filter(Boolean).join(" ") || "Claim";

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        backLink={{ href: "/claims", label: "Claims" }}
        title={`${titlePrefix}, ${monthLabel(claim.period, claim.part)}`}
        status={<StatusPill tone={badge.tone} icon={badge.icon} label={STATUS_TEXT[claim.status]} />}
        description={
          claim.deadline
            ? `File by ${formatDate(claim.deadline)}${note ? ` · ${note}` : ""}`
            : `${lines.length.toLocaleString("en-IN")} qualifying invoice lines across ${retailers.length.toLocaleString("en-IN")} ${retailers.length === 1 ? "retailer" : "retailers"}.`
        }
      />

      <section
        aria-labelledby="claim-summary-heading"
        className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
      >
        <div className="flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="min-w-0 space-y-1.5">
            <h2 id="claim-summary-heading" className="font-sans text-sm font-semibold text-ink-muted">
              Claim amount
            </h2>
            <p className="tabular font-sans text-4xl font-bold tracking-tight text-ink sm:text-5xl">
              {formatInr(claim.totalPaise)}
            </p>
            {note && (state.kind === "passed" || state.kind === "soon") && (
              <p
                className={`inline-flex items-center gap-1.5 pt-1 font-sans text-sm font-semibold ${
                  state.kind === "passed" ? "text-violation" : "text-check"
                }`}
              >
                <AlertTriangle aria-hidden className="size-4 shrink-0" />
                <span>{note}</span>
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 font-sans text-sm sm:flex sm:flex-wrap sm:items-end">
            <div>
              <dt className="text-ink-muted">Paid so far</dt>
              <dd className="tabular mt-0.5 text-base font-bold text-ok">{formatInr(claim.settledPaise)}</dd>
            </div>
            {shortPaidPaise > 0 && (
              <div>
                <dt className="text-ink-muted">Short paid</dt>
                <dd className="tabular mt-0.5 text-base font-bold text-violation">{formatInr(shortPaidPaise)}</dd>
              </div>
            )}
            <div>
              <dt className="text-ink-muted">Supporting lines</dt>
              <dd className="tabular mt-0.5 text-base font-semibold text-ink">
                {lines.length.toLocaleString("en-IN")} ({invoiceCount.toLocaleString("en-IN")}{" "}
                {invoiceCount === 1 ? "invoice" : "invoices"})
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line bg-surface-subtle/40 px-5 py-4 font-sans sm:px-6">
          <a href={`/claims/${id}/support?format=xlsx`} className={buttonVariants()}>
            <FileSpreadsheet aria-hidden className="size-4" />
            Support sheet (Excel)
          </a>
          <a href={`/claims/${id}/support?format=csv`} className={buttonVariants({ variant: "outline" })}>
            <Download aria-hidden className="size-4" />
            Support sheet (CSV)
          </a>
          <Link href={`/claims/${id}/summary`} className={buttonVariants({ variant: "outline" })}>
            <Printer aria-hidden className="size-4" />
            One-page summary
          </Link>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <section
          aria-labelledby="status"
          className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
        >
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 id="status" className="font-sans text-base font-semibold text-ink">
              Where this claim stands
            </h2>
          </div>

          <div className="px-5 py-5 sm:px-6">
            {claim.status === "draft" ? (
              <ActionForm action={fileClaim.bind(null, id)} className="space-y-4">
                <p className="font-sans text-sm text-ink-muted">
                  Once you have sent this claim to the brand, mark it as filed. A filed claim is never rebuilt.
                </p>
                <Button type="submit">Mark as filed</Button>
              </ActionForm>
            ) : (
              <div className="space-y-5">
                <ActionForm action={payClaim.bind(null, id)} className="space-y-3">
                  <div className="space-y-2">
                    <label htmlFor="paid" className={`${labelClass} block`}>
                      Amount the brand has paid (₹)
                    </label>
                    <input
                      id="paid"
                      name="paid"
                      inputMode="decimal"
                      defaultValue={claim.settledPaise ? (claim.settledPaise / 100).toFixed(2) : ""}
                      className={`${controlClass} tabular`}
                    />
                  </div>
                  <Button type="submit">Save payment</Button>
                </ActionForm>

                {shortPaidPaise > 0 && (
                  <p className="flex items-start gap-2 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-2.5 font-sans text-sm font-medium text-violation">
                    <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <span className="tabular">Short paid by {formatInr(shortPaidPaise)}.</span>
                  </p>
                )}

                {claim.status !== "disputed" && (
                  <div className="border-t border-line pt-4">
                    <ActionForm action={disputeClaim.bind(null, id)}>
                      <Button type="submit" variant="outline">
                        Mark as disputed
                      </Button>
                    </ActionForm>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section
          aria-labelledby="rules"
          className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
        >
          <div className="flex items-center gap-2 border-b border-line px-5 py-4 sm:px-6">
            <FileText aria-hidden className="size-4 shrink-0 text-stamp" />
            <h2 id="rules" className="font-sans text-base font-semibold text-ink">
              The scheme wording this claim rests on
            </h2>
          </div>

          <div className="px-5 py-5 sm:px-6">
            {quotes.length === 0 ? (
              <p className="font-sans text-sm text-ink-muted">No circular clause quotes recorded for these lines.</p>
            ) : (
              <ul className="space-y-3">
                {quotes.map((q) => (
                  <li key={`${q.clausePage}|${q.clauseQuote}`}>
                    <blockquote className="border-l-2 border-highlighter bg-surface-subtle/60 px-4 py-3 font-serif text-base leading-relaxed text-ink">
                      <span>{q.clauseQuote}</span>
                      <span className="tabular ml-2 font-sans text-sm text-ink-muted">· page {q.clausePage}</span>
                    </blockquote>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section
        aria-labelledby="retailers"
        className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
          <h2 id="retailers" className="font-sans text-base font-semibold text-ink">
            By retailer
          </h2>
          <p className="tabular font-sans text-sm text-ink-muted">
            {retailers.length.toLocaleString("en-IN")} {retailers.length === 1 ? "retailer" : "retailers"} ·{" "}
            {invoiceCount.toLocaleString("en-IN")} {invoiceCount === 1 ? "invoice" : "invoices"}
          </p>
        </div>

        <ul className="divide-y divide-line font-sans">
          {retailers.map((r) => {
            const retailerLines = byRetailer.get(r.retailer) ?? [];
            return (
              <li key={r.retailer}>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none flex-col items-stretch gap-2 px-4 py-3.5 transition-[background-color] duration-[160ms] select-none hover:bg-surface-subtle/40 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 [&::-webkit-details-marker]:hidden">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ChevronDown
                        aria-hidden
                        className="size-4 shrink-0 text-ink-muted transition-transform duration-[160ms] group-open:rotate-180"
                      />
                      <span className="min-w-0 break-words font-semibold text-ink [overflow-wrap:anywhere]">
                        {r.retailer}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-baseline justify-between gap-4 pl-6 text-sm sm:justify-end sm:pl-0">
                      <span className="tabular text-ink-muted">
                        {r.invoices.toLocaleString("en-IN")} invoice{r.invoices === 1 ? "" : "s"}
                      </span>
                      <span className="tabular font-semibold text-ink">{formatInr(r.amountPaise)}</span>
                    </div>
                  </summary>

                  <div className="border-t border-line bg-surface-subtle/30 px-5 py-2 sm:px-6">
                    <ul className="divide-y divide-line/80 text-sm">
                      {retailerLines.map((l, idx) => (
                        <li
                          key={`${l.voucherNo}-${l.date}-${l.item}-${idx}`}
                          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
                        >
                          <span className="min-w-0 text-ink">
                            <span className="font-semibold">{l.voucherNo}</span>
                            <span className="tabular text-ink-muted"> · {formatDate(l.date)} · </span>
                            <span>{l.item}</span>
                            <span className="tabular text-ink-muted"> × {l.quantity.toLocaleString("en-IN")}</span>
                          </span>
                          <span className="tabular shrink-0 font-semibold text-ink">{formatInr(l.amountPaise)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
