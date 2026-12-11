import Link from "next/link";
import { CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth/forms";
import { tryDemo } from "./demo/actions";

const DEMO_ERRORS: Record<string, string> = {
  seed: "The demo could not be set up just now. Try again in a minute.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  const problem = demo ? (DEMO_ERRORS[demo] ?? authErrorMessage(demo) ?? "The demo could not be opened. Try again.") : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20 xl:px-0">
      <h1 className="heading max-w-3xl">Claim back every rupee of scheme discount you have paid out.</h1>
      <p className="mt-4 max-w-xl text-lg">
        Upload a brand&apos;s scheme circular. Every invoice is checked against it, and each claim comes with proof.
      </p>
      <form action={tryDemo} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 font-sans">
        <Button type="submit" size="lg">
          Try the demo
        </Button>
        <Link href="/sign-in" className="text-stamp">
          Sign in
        </Link>
      </form>
      {problem && (
        <p role="alert" className="mt-4 flex gap-2 font-sans text-violation">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          {problem}
        </p>
      )}

      <section aria-labelledby="example" className="mt-20 max-w-2xl">
        <h2 id="example" className="font-sans text-2xl font-bold">
          What goes wrong without it
        </h2>
        <p className="mt-3">
          A brand&apos;s scheme says: buy ₹50,000 of Marie Gold in a month and get 2%, buy ₹1,00,000 and get 3%. Your biller
          gives Sharma Stores 3% on an invoice, but Sharma Stores is only at ₹62,400 this month. The brand pays 2%, and the
          difference is yours to absorb.
        </p>
        <p className="mt-3">
          Scheme Claim Desk reads the circular, keeps the exact words it relied on, and flags that invoice before it is
          dispatched. At month end it builds the claim, line by line, so a brand has nothing to reject.
        </p>
      </section>

      <section aria-labelledby="how" className="mt-14 max-w-2xl">
        <h2 id="how" className="font-sans text-2xl font-bold">
          How the numbers are made
        </h2>
        <p className="mt-3">
          A model reads the circular, and every value it gives must come with a quote that is found word for word in the
          document. Code, not the model, does all the arithmetic. If the reading cannot be verified, you fill the rule in
          by hand.
        </p>
      </section>
    </main>
  );
}
