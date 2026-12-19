import { Money } from "@/components/desk/Money";
import type { Figures } from "@/claims/figures";

export type BrandRow = { brandId: string; name: string; figures: Figures };

// Brand by brand: what is claimable (eligible), what has been filed, what has come back, and what
// is still unclaimed. The largest unclaimed amount comes first.
export function BrandClaimsTable({ rows }: { rows: readonly BrandRow[] }) {
  const sorted = [...rows].sort((a, b) => b.figures.notYetClaimed - a.figures.notYetClaimed || a.name.localeCompare(b.name));
  return (
    <section aria-labelledby="brands-title" className="panel overflow-hidden">
      <div className="flex items-baseline justify-between gap-2 border-b border-line px-5 py-3 sm:px-6">
        <h2 id="brands-title" className="section-title">
          Claims by brand
        </h2>
        <p className="meta tabular">
          {sorted.length} {sorted.length === 1 ? "brand" : "brands"}
        </p>
      </div>
      {sorted.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-secondary sm:px-6">No claimable discounts are recorded for the last check.</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Brand</th>
                  <th scope="col" className="num">Eligible</th>
                  <th scope="col" className="num">Filed</th>
                  <th scope="col" className="num">Received</th>
                  <th scope="col" className="num">Unclaimed</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map(({ brandId, name, figures: f }) => (
                  <tr key={brandId}>
                    <td className="font-medium text-ink">{name}</td>
                    <td className="num"><Money paise={f.owed} fixed /></td>
                    <td className="num"><Money paise={f.claimed} fixed /></td>
                    <td className="num"><Money paise={f.settled} fixed /></td>
                    <td className="num font-semibold"><Money paise={f.notYetClaimed} fixed tone={f.notYetClaimed > 0 ? "violation" : undefined} className={f.notYetClaimed > 0 ? "!text-stamp" : ""} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-line md:hidden">
            {sorted.map(({ brandId, name, figures: f }) => (
              <li key={brandId} className="space-y-2 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-medium text-ink">{name}</span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs text-ink-faint">Unclaimed</span>
                    <Money paise={f.notYetClaimed} className="font-semibold" />
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  {([["Eligible", f.owed], ["Filed", f.claimed], ["Received", f.settled]] as const).map(([label, paise]) => (
                    <div key={label}>
                      <dt className="text-xs text-ink-faint">{label}</dt>
                      <dd><Money paise={paise} /></dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
