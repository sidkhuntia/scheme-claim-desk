import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleX } from "lucide-react";
import { loadDashboard } from "@/claims/store";
import { AttentionList } from "@/components/dashboard/AttentionList";
import { BrandClaimsTable } from "@/components/dashboard/BrandClaimsTable";
import { LastEvaluationStatus } from "@/components/dashboard/LastEvaluationStatus";
import { FinancialSummary } from "@/components/dashboard/FinancialSummary";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { Money } from "@/components/desk/Money";
import { PageHeader } from "@/components/desk/PageHeader";
import { Button } from "@/components/ui/button";
import { workspaceToday } from "@/demo/clock";
import { userClient } from "@/lib/db";
import { formatDate, formatMonth } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { buildAttention, monthlyComparison } from "@/workspace/attention";
import { loadWorkspaceState } from "@/workspace/facts";
import { evaluationFreshness } from "@/workspace/freshness";
import { deriveOnboarding } from "@/workspace/onboarding";

export const metadata: Metadata = { title: "Overview | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  const { tenant } = await requireTenant();
  const db = await userClient();
  const [state, data] = await Promise.all([loadWorkspaceState(db), loadDashboard(db)]);
  const today = workspaceToday(tenant.isDemo);
  const onboarding = deriveOnboarding(state.facts);
  const freshness = evaluationFreshness(state.freshnessFacts);
  const { figs, brandNames, claims, versions, review, awaiting, run } = data;
  const total = figs.total;

  const attention = buildAttention({
    today,
    claims: claims.map((c) => ({
      id: c.id,
      schemeCode: versions.get(c.ruleVersionId)?.schemeCode ?? "Claim",
      period: c.period,
      part: c.part,
      status: c.status,
      deadline: c.deadline,
      totalPaise: c.totalPaise,
      settledPaise: c.settledPaise,
    })),
    review,
    // The out-of-date check has its own banner with the button; listing it again is noise.
    freshness: { state: "none" },
  });
  const brandRows = [...figs.byBrand.entries()].map(([brandId, f]) => ({ brandId, name: brandNames.get(brandId) ?? "Brand", figures: f }));
  const months = monthlyComparison(claims);

  const scope = [
    state.confirmedSchemeCount > 0 ? `${state.confirmedSchemeCount} confirmed ${state.confirmedSchemeCount === 1 ? "scheme" : "schemes"}` : "No confirmed schemes",
    state.invoiceRange ? `invoices ${formatDate(state.invoiceRange.from)} to ${formatDate(state.invoiceRange.to)}` : "no invoices imported",
  ].join(" · ");

  const primary = !onboarding.complete && onboarding.next
    ? { href: onboarding.next.href, label: onboarding.next.action }
    : freshness.state === "stale"
      ? null
      : total.notYetClaimed > 0
        ? { href: "/claims", label: "Prepare claims" }
        : { href: "/results", label: "Review invoices" };

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title={tenant.name}
        description={
          <>
            Overview · {scope}
          </>
        }
        actions={
          <>
            <Button asChild size="lg" variant={primary ? "outline" : "default"} className="md:h-[38px]">
              <Link href="/daily">Daily check</Link>
            </Button>
            {primary && (
              <Button asChild size="lg" className="md:h-[38px]">
                <Link href={primary.href}>
                  {primary.label}
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </Button>
            )}
          </>
        }
      />

      {tenant.isDemo && (
        <details className="panel px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">Two-minute walkthrough · Find the ₹26.40 overpayment</summary>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-secondary">
            <li>Open <Link className="font-semibold text-stamp underline" href="/daily">Daily check</Link> and choose <strong>Load six sample invoices</strong>. This previews the check without saving.</li>
            <li>Open the evidence for <strong>INV-2291</strong>. Compare the 3% discount with the 2% slab in the circular.</li>
            <li>Open <Link className="font-semibold text-stamp underline" href="/claims">Claims</Link>, choose a filed claim and download its support sheet to trace the total back to invoices.</li>
          </ol>
          <p className="mt-3 text-ink-secondary">All names and amounts are fictional. Use sample files only.</p>
        </details>
      )}

      {reset === "done" && (
        <p role="status" className="flex items-center gap-2 rounded-control border border-ok/25 bg-ok-tint px-3 py-2.5 text-sm text-ok">
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
          Your sample workspace is back to where the walkthrough starts. Only your copy was reset.
        </p>
      )}
      {reset === "failed" && (
        <p role="alert" className="flex items-center gap-2 rounded-control border border-violation/25 bg-violation-tint px-3 py-2.5 text-sm text-violation">
          <CircleX aria-hidden className="size-4 shrink-0" />
          The sample could not be reset just now. Try again.
        </p>
      )}

      {!run && <LastEvaluationStatus run={null} freshness={freshness} />}

      {!onboarding.complete && !run && <OnboardingChecklist onboarding={onboarding} />}

      {run && (
        <>
          <FinancialSummary
            notYetClaimedPaise={total.notYetClaimed}
            awaitingPaise={awaiting.awaitingPaise}
            shortPaidPaise={awaiting.shortPaidPaise}
            disputedPaise={awaiting.disputedPaise}
            reviewLines={review.lines}
            excessPaise={review.excessPaise}
          />
          <LastEvaluationStatus run={{ createdAt: run.createdAt, lineCount: run.lineCount }} freshness={freshness} />
          <AttentionList items={attention} />
          <BrandClaimsTable rows={brandRows} />
          {months && (
            <section aria-labelledby="months-title" className="panel overflow-hidden">
              <div className="border-b border-line px-5 py-3 sm:px-6">
                <h2 id="months-title" className="section-title">
                  Filed and received by month
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col" className="num">Claims</th>
                      <th scope="col" className="num">Filed</th>
                      <th scope="col" className="num">Received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((m) => (
                      <tr key={m.period}>
                        <td className="font-medium">{formatMonth(m.period)}</td>
                        <td className="num">{m.claims}</td>
                        <td className="num"><Money paise={m.claimedPaise} fixed /></td>
                        <td className="num"><Money paise={m.receivedPaise} fixed /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {!onboarding.complete && <OnboardingChecklist onboarding={onboarding} />}
        </>
      )}
    </main>
  );
}
