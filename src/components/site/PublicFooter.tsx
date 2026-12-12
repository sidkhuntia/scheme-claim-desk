import Link from "next/link";
import { BrandMark } from "@/components/desk/BrandMark";

export function PublicFooter() {
  return (
    <footer className="border-t border-line bg-sheet print:hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-2">
          <BrandMark href="/" size="sm" />
          <p className="max-w-xl font-sans text-sm text-ink-muted">
            Scheme Claim Desk checks invoices against the schemes you confirm. It does not file claims with brands.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-sans text-sm">
          <Link href="/sign-in" className="inline-flex min-h-11 items-center text-ink-muted no-underline hover:text-ink">
            Sign in
          </Link>
          <Link href="/sign-up" className="inline-flex min-h-11 items-center text-ink-muted no-underline hover:text-ink">
            Create an account
          </Link>
        </div>
      </div>
    </footer>
  );
}
