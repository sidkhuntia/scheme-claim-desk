import Link from "next/link";
import { Calculator, CircleX, FileCheck2, TableProperties } from "lucide-react";
import { tryDemo } from "@/app/demo/actions";
import { LandingProofDemo } from "@/components/public/LandingProofDemo";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth/forms";

const DEMO_ERRORS: Record<string, string> = {
  seed: "The demo could not be set up just now. Try again in a minute.",
};

const TRUST_PILLARS = [
  {
    icon: Calculator,
    title: "Code does every rupee calculation",
    body: "The model only reads the circular text. Once you confirm a rule, deterministic code checks every invoice line to the paisa and computes the exact slab or flat-rate variance.",
  },
  {
    icon: FileCheck2,
    title: "Every rule stays tied to the circular",
    body: "Each extracted date, pack exclusion, and slab tier must match a verbatim quote inside the circular. If a field cannot be verified, you review and enter it yourself before claims are built.",
  },
  {
    icon: TableProperties,
    title: "Built for Tally exports and circular photos",
    body: "Upload Tally CSV or Excel sales registers alongside brand PDFs or WhatsApp photos. Export retailer-wise Excel, CSV, or a printable one-page claim summary.",
  },
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  const problem = demo ? (DEMO_ERRORS[demo] ?? authErrorMessage(demo) ?? "The demo could not be opened. Try again.") : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <section aria-labelledby="hero-heading" className="max-w-3xl">
        <h1 id="hero-heading" className="hero-title text-ink">
          Claim back every rupee of scheme discount you have paid out.
        </h1>
        <p className="mt-5 max-w-2xl font-sans text-base text-ink-muted">
          Upload each brand&apos;s circular and your Tally register. Code checks every invoice against the exact wording
          and builds the claim sheet.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <form action={tryDemo}>
            <Button type="submit" size="lg">
              Try the demo
            </Button>
          </form>
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center font-sans text-base font-semibold text-stamp underline decoration-stamp/40 underline-offset-4 hover:text-stamp-hover hover:decoration-stamp"
          >
            Sign in
          </Link>
        </div>

        {problem && (
          <div
            role="alert"
            className="mt-5 flex max-w-xl items-start gap-2.5 rounded-control border border-violation/30 bg-violation-tint px-3.5 py-2.5 font-sans text-sm font-medium text-violation"
          >
            <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>{problem}</span>
          </div>
        )}
      </section>

      <section aria-labelledby="proof-preview-heading" className="mt-14 sm:mt-16">
        <div className="mb-5 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
          <h2 id="proof-preview-heading" className="heading text-ink">
            See how an invoice is checked against the circular
          </h2>
          <p className="font-sans text-sm text-ink-muted">
            Switch between a daily dispatch check and a month-end claim.
          </p>
        </div>
        <LandingProofDemo />
      </section>

      <section aria-labelledby="how-heading" className="mt-16 sm:mt-20">
        <h2 id="how-heading" className="heading max-w-2xl text-ink">
          How the numbers are verified
        </h2>
        <div className="mt-6 overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]">
          <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
            {TRUST_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.title} className="min-w-0 p-5 sm:p-6">
                  <Icon aria-hidden className="size-5 text-stamp" />
                  <h3 className="mt-3 font-sans text-base font-semibold text-ink">{pillar.title}</h3>
                  <p className="mt-2 font-sans text-sm leading-relaxed text-ink-muted">{pillar.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="demo-walkthrough-heading"
        className="mt-16 rounded-sheet border border-line bg-surface-subtle/60 px-6 py-8 sm:mt-20 sm:px-8 sm:py-10"
      >
        <div className="max-w-2xl">
          <h2 id="demo-walkthrough-heading" className="heading text-ink">
            Inspect a pre-loaded distributorship in two minutes
          </h2>
          <p className="mt-3 font-sans text-base text-ink-muted">
            Open the demo workspace with sample circulars, three months of Tally sales invoices, daily slab mismatches,
            and month-end claim packs ready to review.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <form action={tryDemo}>
              <Button type="submit" size="lg">
                Try the demo
              </Button>
            </form>
            <Link
              href="/sign-up"
              className="inline-flex min-h-11 items-center font-sans text-base font-semibold text-stamp underline decoration-stamp/40 underline-offset-4 hover:text-stamp-hover hover:decoration-stamp"
            >
              Create an account
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
