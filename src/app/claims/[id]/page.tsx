import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadClaim, loadSupportLines, loadVersionInfo } from "@/claims/store";
import { retailerTotals } from "@/claims/support";
import { monthLabel, STATUS_TEXT } from "@/claims/types";
import { istDateOf } from "@/engine";
import { ActionForm } from "@/components/ActionForm";
import { Button, buttonVariants } from "@/components/ui/button";
import { controlClass, labelClass } from "@/components/field-styles";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { disputeClaim, fileClaim, payClaim } from "../actions";

export const metadata: Metadata = { title: "Claim | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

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
  const quotes = [...new Map(lines.filter((l) => l.clauseQuote).map((l) => [`${l.clausePage}|${l.clauseQuote}`, l])).values()];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <p className="font-sans text-sm">
        <Link href="/claims" className="text-stamp">
          Claims
        </Link>
      </p>
      <h1 className="heading mt-2">
        {v?.brandName} {v?.schemeCode}, {monthLabel(claim.period, claim.part)}
      </h1>
      <p className="tabular mt-2 font-sans text-3xl font-bold">{formatInr(claim.totalPaise)}</p>
      <p className="mt-1 font-sans">
        {STATUS_TEXT[claim.status]}
        {claim.settledPaise > 0 && ` · paid ${formatInr(claim.settledPaise)}`}
        {claim.deadline && <span className="text-ink-muted"> · file by {formatDate(claim.deadline)}</span>}
      </p>
      {note && <p className={`mt-1 font-sans font-semibold ${state.kind === "passed" ? "text-violation" : state.kind === "soon" ? "text-check" : "text-ink-muted"}`}>{note}</p>}

      <div className="mt-6 flex flex-wrap gap-3 font-sans">
        <a href={`/claims/${id}/support?format=xlsx`} className={buttonVariants()}>
          Support sheet (Excel)
        </a>
        <a href={`/claims/${id}/support?format=csv`} className={buttonVariants({ variant: "outline" })}>
          Support sheet (CSV)
        </a>
        <Link href={`/claims/${id}/summary`} className={buttonVariants({ variant: "outline" })}>
          One-page summary
        </Link>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_3fr]">
        <section aria-labelledby="status">
          <h2 id="status" className="font-sans text-xl font-bold">
            Where this claim stands
          </h2>
          {claim.status === "draft" ? (
            <ActionForm action={fileClaim.bind(null, id)} className="mt-3">
              <p className="max-w-prose">Once you have sent this claim to the brand, mark it as filed. A filed claim is never rebuilt.</p>
              <Button type="submit" className="mt-3">
                Mark as filed
              </Button>
            </ActionForm>
          ) : (
            <div className="mt-3 space-y-4">
              <ActionForm action={payClaim.bind(null, id)} className="space-y-2">
                <label htmlFor="paid" className={`${labelClass} block`}>
                  Amount the brand has paid (₹)
                </label>
                <input id="paid" name="paid" inputMode="decimal" defaultValue={claim.settledPaise ? (claim.settledPaise / 100).toFixed(2) : ""} className={controlClass} />
                <Button type="submit">Save payment</Button>
              </ActionForm>
              {claim.status !== "disputed" && (
                <ActionForm action={disputeClaim.bind(null, id)}>
                  <Button type="submit" variant="outline">
                    Mark as disputed
                  </Button>
                </ActionForm>
              )}
              {claim.status !== "settled" && claim.settledPaise > 0 && (
                <p className="font-sans text-violation">Short paid by {formatInr(claim.totalPaise - claim.settledPaise)}.</p>
              )}
            </div>
          )}
        </section>

        <section aria-labelledby="rules">
          <h2 id="rules" className="font-sans text-xl font-bold">
            The scheme wording this claim rests on
          </h2>
          <ul className="mt-3 space-y-3">
            {quotes.map((q) => (
              <li key={`${q.clausePage}|${q.clauseQuote}`}>
                <blockquote className="border-l-2 border-line pl-3 font-serif text-ink-muted">
                  {q.clauseQuote} <span className="font-sans text-sm">· page {q.clausePage}</span>
                </blockquote>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="retailers" className="mt-10">
        <h2 id="retailers" className="font-sans text-xl font-bold">
          By retailer
        </h2>
        <ul className="mt-3 font-sans">
          {retailers.map((r) => (
            <li key={r.retailer} className="border-b border-line">
              <details>
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-4 py-2">
                  <span className="font-semibold">{r.retailer}</span>
                  <span className="text-sm text-ink-muted">
                    {r.invoices} invoice{r.invoices === 1 ? "" : "s"} <span className="tabular font-semibold text-ink">{formatInr(r.amountPaise)}</span>
                  </span>
                </summary>
                <ul className="pb-3 text-sm">
                  {byRetailer.get(r.retailer)!.map((l) => (
                    <li key={`${l.voucherNo}-${l.item}`} className="grid grid-cols-[1fr_auto] gap-x-4 py-1">
                      <span>
                        {l.voucherNo} · {formatDate(l.date)} · {l.item} × {l.quantity}
                      </span>
                      <span className="tabular">{formatInr(l.amountPaise)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
