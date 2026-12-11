import type { Metadata } from "next";
import Link from "next/link";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadClaims, loadVersionInfo } from "@/claims/store";
import { monthLabel, STATUS_TEXT } from "@/claims/types";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";
import { BuildClaimsForm } from "./BuildClaimsForm";

export const metadata: Metadata = { title: "Claims | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const ROW = "grid gap-x-4 gap-y-1 md:grid-cols-[1fr_8rem_7rem_9rem_1.2fr]";

export default async function ClaimsPage() {
  await requireTenant();
  const db = await userClient();
  const [claims, versions] = await Promise.all([loadClaims(db), loadVersionInfo(db)]);
  const today = istDateOf(new Date());

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <h1 className="heading">Claims</h1>
      <p className="mt-2 max-w-prose">
        One claim for each scheme and month, built from the latest check. Every rupee in it comes from an invoice line
        that matches the scheme.
      </p>
      <div className="mt-6">
        <BuildClaimsForm label={claims.length ? "Build claims again" : "Build claims"} />
      </div>

      {claims.length === 0 ? (
        <p className="mt-8">No claims yet. Check your invoices on the Results page, then build claims.</p>
      ) : (
        <div className="mt-8 font-sans">
          <div className={`${ROW} hidden border-b border-line py-2 text-sm font-medium text-ink-muted md:grid`}>
            <span>Scheme</span>
            <span>Month</span>
            <span className="text-right">Claim</span>
            <span>Status</span>
            <span>Deadline</span>
          </div>
          <ul>
            {claims.map((c) => {
              const v = versions.get(c.ruleVersionId);
              const state = deadlineState(c.deadline, c.status, today);
              const note = deadlineText(state);
              return (
                <li key={c.id} className={`${ROW} border-b border-line py-3`}>
                  <div>
                    <Link href={`/claims/${c.id}`} className="font-semibold text-stamp">
                      {v ? v.schemeCode : "Scheme"}
                    </Link>
                    <br />
                    <span className="text-sm text-ink-muted">{v?.brandName}</span>
                  </div>
                  <div>{monthLabel(c.period, c.part)}</div>
                  <div className="tabular md:text-right">{formatInr(c.totalPaise)}</div>
                  <div>
                    {STATUS_TEXT[c.status]}
                    {c.settledPaise > 0 && <span className="text-sm text-ink-muted"> · paid {formatInr(c.settledPaise)}</span>}
                  </div>
                  <div className="text-sm">
                    {c.deadline && <span className="text-ink-muted">By {formatDate(c.deadline)}</span>}
                    {note && (
                      <>
                        <br />
                        <span className={state.kind === "passed" ? "font-semibold text-violation" : state.kind === "soon" ? "font-semibold text-check" : "text-ink-muted"}>{note}</span>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </main>
  );
}
