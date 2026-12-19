import type { Metadata } from "next";
import Link from "next/link";
import { FileStack } from "lucide-react";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadClaims, loadVersionInfo } from "@/claims/store";
import { isAwaiting } from "@/claims/awaiting";
import { CLAIM_STATUSES, monthLabel } from "@/claims/types";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { Button } from "@/components/ui/button";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { BuildClaimsForm } from "./BuildClaimsForm";
import { ClaimsTable, type ClaimFilter, type ClaimListRow } from "./ClaimsTable";

export const metadata: Metadata = { title: "Claims | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const FILTERS: readonly ClaimFilter[] = ["all", "awaiting", ...CLAIM_STATUSES];

export default async function ClaimsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireTenant();
  const { status } = await searchParams;
  const initialFilter = FILTERS.find((f) => f === status) ?? "all";
  const db = await userClient();
  const [claims, versions] = await Promise.all([loadClaims(db), loadVersionInfo(db)]);
  const today = istDateOf(new Date());

  const rows: ClaimListRow[] = claims.map((c) => {
    const v = versions.get(c.ruleVersionId);
    const state = deadlineState(c.deadline, c.status, today);
    return {
      id: c.id,
      schemeCode: v ? v.schemeCode : "Scheme",
      brandName: v?.brandName ?? "",
      monthText: monthLabel(c.period, c.part),
      period: c.period,
      awaiting: isAwaiting(c),
      totalPaise: c.totalPaise,
      settledPaise: c.settledPaise,
      status: c.status,
      deadlineTextDate: c.deadline ? formatDate(c.deadline) : null,
      deadlineKind: state.kind,
      deadlineNote: deadlineText(state),
    };
  });

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Claims"
        description="One claim for each scheme and month. Every rupee in a claim comes from an invoice line that matches the scheme."
        actions={<BuildClaimsForm label="Prepare claims" />}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileStack aria-hidden className="size-5" />}
          title="No claims yet"
          description="Check your invoices first, then prepare claims to get a support sheet and a one-page summary for each brand."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/results">Go to invoice review</Link>
            </Button>
          }
        />
      ) : (
        <ClaimsTable key={initialFilter} claims={rows} initialFilter={initialFilter} />
      )}
    </main>
  );
}
