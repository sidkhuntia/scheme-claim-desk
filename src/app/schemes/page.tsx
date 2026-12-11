import type { Metadata } from "next";
import Link from "next/link";
import { listBrands, listVersions } from "@/intake/store";
import { userClient } from "@/lib/db";
import { requireTenant } from "@/lib/tenancy";
import { UploadForm } from "./UploadForm";

export const metadata: Metadata = { title: "Schemes | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const STATUS = { draft: "Needs review", confirmed: "Confirmed", unsupported: "Not supported yet" } as const;

export default async function SchemesPage({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  await requireTenant();
  const { confirmed } = await searchParams;
  const db = await userClient();
  const [brands, versions] = await Promise.all([listBrands(db), listVersions(db)]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <h1 className="heading">Schemes</h1>
      {confirmed && (
        <p role="status" className="mt-3 font-sans text-ok">
          Confirmed. Invoices are checked against this version from now on.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_3fr]">
        <div>
          <h2 className="font-sans text-xl font-bold">Add a circular</h2>
          {brands.length === 0 ? (
            <p className="mt-2">
              Import your <Link href="/catalogue" className="text-stamp">item master</Link> first, so circulars can be
              mapped to your items.
            </p>
          ) : (
            <div className="mt-3">
              <UploadForm brands={brands} />
            </div>
          )}
        </div>

        <div>
          <h2 className="font-sans text-xl font-bold">Your schemes</h2>
          {versions.length === 0 ? (
            <p className="mt-2">No circulars yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[32rem] font-sans">
                <thead>
                  <tr className="border-b border-line text-left text-sm text-ink-muted">
                    <th className="py-2 font-medium">Scheme</th>
                    <th className="py-2 font-medium">Brand</th>
                    <th className="py-2 font-medium">Valid</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((v) => (
                    <tr key={v.id} className="border-b border-line">
                      <td className="py-2">
                        <Link href={`/schemes/${v.id}`} className="font-semibold text-stamp">
                          {v.schemeCode}
                        </Link>
                        <span className="text-ink-muted"> v{v.version}</span>
                      </td>
                      <td className="py-2">{v.brandName}</td>
                      <td className="tabular py-2 text-sm">
                        {v.validFrom && v.validTo ? `${v.validFrom} to ${v.validTo}` : "Not read yet"}
                      </td>
                      <td className="py-2">{STATUS[v.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
