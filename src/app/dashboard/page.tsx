import type { Metadata } from "next";
import Link from "next/link";
import { deadlineState, deadlineText } from "@/claims/deadline";
import { loadDashboard } from "@/claims/store";
import { monthLabel } from "@/claims/types";
import { istDateOf } from "@/engine";
import { userClient } from "@/lib/db";
import { formatDate, formatInr } from "@/lib/format";
import { requireTenant } from "@/lib/tenancy";

export const metadata: Metadata = { title: "Dashboard | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { tenant } = await requireTenant();
  const { run, figs, brandNames, claims, versions, attention } = await loadDashboard(await userClient());
  const today = istDateOf(new Date());
  const { total } = figs;
  const due = claims
    .map((c) => ({ c, state: deadlineState(c.deadline, c.status, today) }))
    .filter((x) => x.state.kind === "soon" || x.state.kind === "passed");

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <h1 className="heading">{tenant.name}</h1>

      {!run ? (
        <section className="mt-6 max-w-prose font-sans">
          <p>Nothing has been checked yet. Three steps:</p>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>
              Add each brand&apos;s <Link href="/schemes" className="text-stamp">scheme circular</Link> and confirm the rule.
            </li>
            <li>
              Import your <Link href="/invoices" className="text-stamp">sales register</Link>.
            </li>
            <li>
              <Link href="/results" className="text-stamp">Check the invoices</Link>, then build the claims.
            </li>
          </ol>
        </section>
      ) : (
        <>
          <section aria-labelledby="open" className="mt-6">
            <h2 id="open" className="font-sans text-base font-medium text-ink-muted">
              Not yet claimed
            </h2>
            <p className="tabular font-sans text-5xl font-bold text-stamp">{formatInr(total.notYetClaimed)}</p>
            <p className="mt-2 max-w-prose font-sans">
              {total.notYetClaimed > 0 ? (
                <>
                  Brands owe you this for discounts you gave, and no filed claim has it yet.{" "}
                  <Link href="/claims" className="text-stamp">Build and file claims</Link>.
                </>
              ) : (
                "Everything the schemes say you can claim is in a filed claim."
              )}
            </p>
          </section>

          <dl className="mt-8 grid max-w-xl grid-cols-[1fr_auto] gap-x-8 gap-y-2 font-sans">
            <dt>Owed by brands, all schemes</dt>
            <dd className="tabular text-right font-semibold">{formatInr(total.owed)}</dd>
            <dt>Claimed (filed)</dt>
            <dd className="tabular text-right font-semibold">{formatInr(total.claimed)}</dd>
            <dt>Paid so far</dt>
            <dd className="tabular text-right font-semibold">{formatInr(total.settled)}</dd>
            <dt>Short paid</dt>
            <dd className={`tabular text-right font-semibold ${total.shortPaid > 0 ? "text-violation" : ""}`}>{formatInr(total.shortPaid)}</dd>
          </dl>

          <section aria-labelledby="brands" className="mt-10">
            <h2 id="brands" className="font-sans text-xl font-bold">
              By brand
            </h2>
            <div className="mt-3 hidden gap-x-6 border-b border-line py-2 font-sans text-sm font-medium text-ink-muted sm:grid sm:grid-cols-[1fr_repeat(5,7.5rem)]">
              <span>Brand</span>
              {["Not yet claimed", "Owed", "Claimed", "Paid", "Short paid"].map((h) => (
                <span key={h} className="text-right">
                  {h}
                </span>
              ))}
            </div>
            <ul className="font-sans">
              {[...figs.byBrand.entries()]
                .sort((a, b) => b[1].notYetClaimed - a[1].notYetClaimed)
                .map(([brandId, f]) => (
                  <li key={brandId} className="grid gap-x-6 gap-y-1 border-b border-line py-3 sm:grid-cols-[1fr_repeat(5,7.5rem)]">
                    <span className="font-semibold">{brandNames.get(brandId) ?? "Brand"}</span>
                    <Figure label="Not yet claimed" paise={f.notYetClaimed} strong />
                    <Figure label="Owed" paise={f.owed} />
                    <Figure label="Claimed" paise={f.claimed} />
                    <Figure label="Paid" paise={f.settled} />
                    <Figure label="Short paid" paise={f.shortPaid} />
                  </li>
                ))}
            </ul>
          </section>

          {(due.length > 0 || attention > 0) && (
            <section aria-labelledby="todo" className="mt-10 font-sans">
              <h2 id="todo" className="text-xl font-bold">
                Needs your attention
              </h2>
              <ul className="mt-3 space-y-2">
                {due.map(({ c, state }) => (
                  <li key={c.id}>
                    <Link href={`/claims/${c.id}`} className="text-stamp">
                      {versions.get(c.ruleVersionId)?.schemeCode} {monthLabel(c.period, c.part)}
                    </Link>{" "}
                    <span className={state.kind === "passed" ? "font-semibold text-violation" : "font-semibold text-check"}>{deadlineText(state)}</span>
                    {c.deadline && <span className="text-ink-muted"> (by {formatDate(c.deadline)})</span>}
                  </li>
                ))}
                {attention > 0 && (
                  <li>
                    <Link href="/results" className="text-stamp">
                      {attention.toLocaleString("en-IN")} invoice lines
                    </Link>{" "}
                    give a discount the schemes do not allow.
                  </li>
                )}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

function Figure({ label, paise, strong }: { label: string; paise: number; strong?: boolean }) {
  return (
    <span className="flex justify-between gap-3 sm:block sm:text-right">
      <span className="text-sm text-ink-muted sm:hidden">{label}</span>
      <span className={`tabular block ${strong ? "font-semibold text-stamp" : ""}`}>{formatInr(paise)}</span>
    </span>
  );
}
