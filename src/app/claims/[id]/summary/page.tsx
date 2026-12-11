import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadClaim, loadSupportLines, loadVersionInfo } from "@/claims/store";
import { retailerTotals } from "@/claims/support";
import { istDateOf } from "@/engine";
import { PrintButton } from "@/components/PrintButton";
import { userClient } from "@/lib/db";
import { monthLabel } from "@/claims/types";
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
  const [versions, lines] = await Promise.all([loadVersionInfo(db), loadSupportLines(db, id)]);
  const v = versions.get(claim.ruleVersionId);
  const retailers = retailerTotals(lines);
  const quotes = [...new Map(lines.filter((l) => l.clauseQuote).map((l) => [`${l.clausePage}|${l.clauseQuote}`, l])).values()];
  const invoices = new Set(lines.map((l) => l.voucherNo)).size;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center gap-4 font-sans print:hidden">
        <Link href={`/claims/${id}`} className="text-stamp">
          Back to the claim
        </Link>
        <PrintButton />
      </div>

      <h1 className="heading">Scheme claim</h1>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 font-sans">
        <dt className="text-ink-muted">Claim by</dt>
        <dd className="font-semibold">{tenant.name}</dd>
        <dt className="text-ink-muted">To</dt>
        <dd className="font-semibold">{v?.brandName}</dd>
        <dt className="text-ink-muted">Scheme</dt>
        <dd>{v?.schemeCode}</dd>
        <dt className="text-ink-muted">Month</dt>
        <dd>{monthLabel(claim.period, claim.part)}</dd>
        <dt className="text-ink-muted">Date</dt>
        <dd>{formatDate(istDateOf(new Date()))}</dd>
      </dl>

      <p className="tabular mt-6 font-sans text-3xl font-bold">{formatInr(claim.totalPaise)}</p>
      <p className="font-sans text-ink-muted">
        {lines.length} invoice lines on {invoices} invoices, {retailers.length} retailers. Every line is in the attached support sheet.
      </p>

      <h2 className="mt-8 font-sans text-xl font-bold">By retailer</h2>
      <table className="mt-2 w-full font-sans">
        <thead>
          <tr className="border-b border-line text-left text-sm text-ink-muted">
            <th className="py-1 font-medium">Retailer</th>
            <th className="py-1 text-right font-medium">Invoices</th>
            <th className="py-1 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {retailers.map((r) => (
            <tr key={r.retailer} className="border-b border-line">
              <td className="py-1">{r.retailer}</td>
              <td className="tabular py-1 text-right">{r.invoices}</td>
              <td className="tabular py-1 text-right">{formatInr(r.amountPaise)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="py-2 font-semibold">Total</td>
            <td />
            <td className="tabular py-2 text-right font-semibold">{formatInr(claim.totalPaise)}</td>
          </tr>
        </tfoot>
      </table>

      <h2 className="mt-8 font-sans text-xl font-bold">Scheme wording</h2>
      <ul className="mt-2 space-y-2">
        {quotes.map((q) => (
          <li key={`${q.clausePage}|${q.clauseQuote}`}>
            <blockquote className="border-l-2 border-line pl-3 font-serif">
              {q.clauseQuote} <span className="font-sans text-sm text-ink-muted">· circular page {q.clausePage}</span>
            </blockquote>
          </li>
        ))}
      </ul>
    </main>
  );
}
