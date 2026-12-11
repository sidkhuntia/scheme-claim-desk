import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 xl:px-0">
      <h1 className="heading max-w-2xl">Claim back every rupee of scheme discount you have paid out.</h1>
      <p className="mt-4 max-w-xl">
        Upload a brand&apos;s scheme circular. Scheme Claim Desk turns it into rules, checks each invoice, and builds the claim with proof.
      </p>
      <Link href="/sign-in" className="mt-8 inline-flex min-h-11 items-center rounded-control bg-stamp px-5 font-sans font-medium text-sheet no-underline">
        Sign in
      </Link>
    </main>
  );
}
