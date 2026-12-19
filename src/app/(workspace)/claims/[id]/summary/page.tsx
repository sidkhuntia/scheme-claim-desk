import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { loadClaim, loadSupportLines, loadVersionInfo } from "@/claims/store";
import { retailerTotals } from "@/claims/support";
import { monthLabel } from "@/claims/types";
import { PrintButton } from "@/components/PrintButton";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";

export const metadata: Metadata = { title: "Claim summary | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function SummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant } = await requireTenant();
  const db = await userClient();
  const claim = await loadClaim(db, id);
  if (!claim) notFound();

  const [versions, lines] = await Promise.all([loadVersionInfo(db), loadSupportLines(db, claim)]);
  const v = versions.get(claim.ruleVersionId);
  const retailers = retailerTotals(lines);
  const quotes = [
    ...new Map(lines.filter((l) => l.clauseQuote).map((l) => [`${l.clausePage}|${l.clauseQuote}`, l])).values(),
  ];
  const invoices = new Set(lines.map((l) => l.voucherNo)).size;
  const generatedDate = formatDate(istDateOf(new Date()));
  const periodLabel = monthLabel(claim.period, claim.part);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 print:max-w-none print:px-0 print:py-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 font-sans print:hidden">
        <Link
          href={`/claims/${id}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-secondary no-underline hover:text-stamp"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span>Back to the claim</span>
        </Link>
        <PrintButton />
      </div>

      <article className="panel p-6 sm:p-10 print:rounded-none print:border-0 print:bg-white print:p-0 print:shadow-none">
        <header className="flex flex-col gap-3 border-b-2 border-ink pb-5 print:gap-1 print:pb-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="heading text-ink">Scheme claim{claim.status === "draft" ? " (draft)" : ""}</h1>
            <p className="mt-1 section-title">{tenant.name}</p>
          </div>
          <div className="font-sans text-sm text-ink-secondary sm:text-right">
            <p className="tabular font-semibold text-ink">{periodLabel}</p>
            <p className="tabular mt-0.5">Prepared {generatedDate}</p>
          </div>
        </header>

        <dl className="mt-6 grid gap-x-8 gap-y-3 border-b border-line pb-6 font-sans text-sm print:mt-3 print:gap-y-1 print:pb-3 sm:grid-cols-2">
          <div className="flex justify-between gap-4 border-b border-line/60 pb-2 sm:border-b-0 sm:pb-0">
            <dt className="text-ink-secondary">Claim by</dt>
            <dd className="text-right font-semibold text-ink">{tenant.name}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line/60 pb-2 sm:border-b-0 sm:pb-0">
            <dt className="text-ink-secondary">To</dt>
            <dd className="text-right font-semibold text-ink">{v?.brandName ?? "Brand"}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line/60 pb-2 sm:border-b-0 sm:pb-0">
            <dt className="text-ink-secondary">Scheme</dt>
            <dd className="text-right font-semibold text-ink">{v?.schemeCode ?? "Scheme"}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line/60 pb-2 sm:border-b-0 sm:pb-0">
            <dt className="text-ink-secondary">Month</dt>
            <dd className="tabular text-right font-semibold text-ink">{periodLabel}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line/60 pb-2 sm:border-b-0 sm:pb-0">
            <dt className="text-ink-secondary">Scheme version</dt>
            <dd className="tabular text-right font-semibold text-ink">{v ? `v${v.version}` : "Not available"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-secondary">Date</dt>
            <dd className="tabular text-right font-semibold text-ink">{generatedDate}</dd>
          </div>
          {claim.deadline && (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-secondary">Filing deadline</dt>
              <dd className="tabular text-right font-semibold text-ink">{formatDate(claim.deadline)}</dd>
            </div>
          )}
        </dl>

        <section
          aria-labelledby="claim-total-heading"
          className="mt-6 rounded-control border border-line bg-surface-subtle/50 px-5 py-4 print:mt-3 print:px-3 print:py-2 print:border-ink/25 print:bg-transparent"
        >
          <h2 id="claim-total-heading" className="font-sans text-sm font-semibold text-ink-secondary">
            Total claim amount
          </h2>
          <p className="amount-primary tabular mt-1 print:mt-0 print:text-[26px]">
            {formatInr(claim.totalPaise)}
          </p>
          <p className="tabular mt-1.5 font-sans text-sm text-ink-secondary print:mt-0.5">
            {lines.length.toLocaleString("en-IN")} invoice {lines.length === 1 ? "line" : "lines"} on{" "}
            {invoices.toLocaleString("en-IN")} {invoices === 1 ? "invoice" : "invoices"},{" "}
            {retailers.length.toLocaleString("en-IN")} {retailers.length === 1 ? "retailer" : "retailers"}. Every line
            is in the attached support sheet.
          </p>
        </section>

        <section aria-labelledby="by-retailer-heading" className="mt-8 print:mt-3">
          <h2 id="by-retailer-heading" className="section-title">
            By retailer
          </h2>
          <div className="mt-3 overflow-x-auto print:mt-1 print:overflow-visible">
            <table className="w-full font-sans text-sm print:table-fixed">
              <thead className="print:table-header-group">
                <tr className="border-y border-ink/25 bg-surface-subtle text-left text-ink-secondary print:bg-transparent">
                  <th scope="col" className="py-2.5 pr-4 pl-2 font-semibold print:py-1">
                    Retailer
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold print:py-1">
                    Invoices
                  </th>
                  <th scope="col" className="py-2.5 pr-2 pl-4 text-right font-semibold print:py-1">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {retailers.map((r) => (
                  <tr key={r.retailer} className="break-inside-avoid">
                    <td className="py-2.5 pr-4 pl-2 font-medium text-ink [overflow-wrap:anywhere] print:py-1">
                      {r.retailer}
                    </td>
                    <td className="tabular px-4 py-2.5 text-right text-ink print:py-1">
                      {r.invoices.toLocaleString("en-IN")}
                    </td>
                    <td className="tabular py-2.5 pr-2 pl-4 text-right font-medium text-ink print:py-1">
                      {formatInr(r.amountPaise, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink/40 font-semibold text-ink">
                  <td className="py-3 pr-4 pl-2 print:py-1.5">Total</td>
                  <td className="tabular px-4 py-3 text-right print:py-1.5">
                    {retailers.reduce((sum, r) => sum + r.invoices, 0).toLocaleString("en-IN")}
                  </td>
                  <td className="tabular py-3 pr-2 pl-4 text-right print:py-1.5">{formatInr(claim.totalPaise, true)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {quotes.length > 0 && (
          <section aria-labelledby="wording-heading" className="mt-8 print:mt-3">
            <h2 id="wording-heading" className="section-title">
              Scheme wording
            </h2>
            <ul className="mt-3 space-y-2.5 print:mt-1 print:space-y-1">
              {quotes.map((q) => (
                <li key={`${q.clausePage}|${q.clauseQuote}`}>
                  <blockquote className="rounded-control bg-surface-subtle px-4 py-2.5 font-serif text-sm leading-relaxed text-ink print:rounded-none print:bg-transparent print:px-0 print:py-1">
                    <span>{q.clauseQuote}</span>
                    <span className="tabular ml-1.5 font-sans text-sm text-ink-secondary">
                      · circular page {q.clausePage}
                    </span>
                  </blockquote>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="mt-10 flex flex-col gap-6 border-t border-line pt-5 font-sans text-sm text-ink-secondary break-inside-avoid print:mt-4 print:gap-3 print:pt-3 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-md">
            Prepared from verified scheme circular rules and matched sales register lines. Attached support sheet lists
            every invoice and SKU line item.
          </p>
          <div className="shrink-0 sm:text-right">
            <p className="font-semibold text-ink">For {tenant.name}</p>
            <p className="mt-8 border-t border-line pt-1.5 text-sm text-ink-secondary">Authorised signatory</p>
          </div>
        </footer>
      </article>
    </main>
  );
}
