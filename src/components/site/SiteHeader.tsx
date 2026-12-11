import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { getSessionUser } from "@/lib/auth/session";
import { getTenant } from "@/lib/tenancy";
import { DemoBar } from "./DemoBar";

const linkClass =
  "flex min-h-11 items-center px-2 font-sans text-sm font-medium text-ink-muted no-underline hover:text-ink sm:px-3";

export async function SiteHeader() {
  const user = await getSessionUser().catch(() => null);
  const tenant = user ? await getTenant().catch(() => null) : null;
  return (
    <>
    <header className="sticky top-0 z-20 border-b border-line bg-paper">
      <div className="px-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 py-2 sm:h-16 sm:py-0">
          <Link href="/" className="font-sans text-xl font-extrabold tracking-[-0.03em] text-ink no-underline">
            Scheme Claim Desk
          </Link>
          <nav aria-label="Main" className="order-last -mx-2 flex w-full flex-wrap items-center sm:order-none sm:mx-0 sm:w-auto sm:gap-2">
            {user ? (
              <>
                <Link href="/dashboard" className={linkClass}>
                  Dashboard
                </Link>
                <Link href="/schemes" className={linkClass}>
                  Schemes
                </Link>
                <Link href="/invoices" className={linkClass}>
                  Invoices
                </Link>
                <Link href="/results" className={linkClass}>
                  Results
                </Link>
                <Link href="/claims" className={linkClass}>
                  Claims
                </Link>
                <Link href="/daily" className={linkClass}>
                  Daily check
                </Link>
                <Link href="/catalogue" className={linkClass}>
                  Catalogue
                </Link>
                <form action={signOut}>
                  <button type="submit" className={`${linkClass} cursor-pointer bg-transparent`}>
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <Link href="/sign-in" className={linkClass}>
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
    {tenant?.isDemo && <DemoBar />}
    </>
  );
}
