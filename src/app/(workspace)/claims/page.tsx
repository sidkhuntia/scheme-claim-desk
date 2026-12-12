import type { Metadata } from "next";
import Link from "next/link";
import { FileStack } from "lucide-react";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadClaims, loadVersionInfo } from "@/claims/store";
import { monthLabel } from "@/claims/types";
import { EmptyState } from "@/components/desk/EmptyState";
import { PageHeader } from "@/components/desk/PageHeader";
import { Button } from "@/components/ui/button";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { BuildClaimsForm } from "./BuildClaimsForm";
import { ClaimsTable, type ClaimListRow } from "./ClaimsTable";

export const metadata: Metadata = { title: "Claims | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function ClaimsPage() {
  await requireTenant();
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
      totalPaise: c.totalPaise,
      settledPaise: c.settledPaise,
      status: c.status,
      deadlineTextDate: c.deadline ? formatDate(c.deadline) : null,
      deadlineKind: state.kind,
      deadlineNote: deadlineText(state),
    };
  });

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Claims"
        description="One claim for each scheme and month, built from the latest check. Every rupee in it comes from an invoice line that matches the scheme."
        actions={<BuildClaimsForm label={claims.length ? "Build claims again" : "Build claims"} />}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileStack aria-hidden className="size-5" />}
          title="No claims yet"
          description="Check your invoices on the Results page first, then build claims to generate brand-ready support sheets and summaries."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/results">Go to Results</Link>
            </Button>
          }
        />
      ) : (
        <ClaimsTable claims={rows} />
      )}
    </main>
  );
}
