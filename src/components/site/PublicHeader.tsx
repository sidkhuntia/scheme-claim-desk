import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { tryDemo } from "@/app/demo/actions";
import { BrandMark } from "@/components/desk/BrandMark";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/session";

export async function PublicHeader() {
  const user = await getSessionUser().catch(() => null);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-sheet/95 backdrop-blur-xs print:hidden">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:h-16 sm:gap-4 sm:px-6 sm:py-0">
        <BrandMark href="/" size="sm" className="min-w-0 shrink" />

        <nav aria-label="Main" className="flex shrink-0 items-center gap-1 sm:gap-3">
          {user ? (
            <>
              <form action={signOut}>
                <Button type="submit" variant="ghost" size="sm" className="px-2 text-ink-muted hover:text-ink sm:px-3.5">
                  Sign out
                </Button>
              </form>
              <Button asChild size="sm" className="px-2.5 sm:px-4">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="inline-flex min-h-11 items-center rounded-control px-2 font-sans text-sm font-medium text-ink-muted no-underline transition-[color,background-color] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface-subtle hover:text-ink sm:px-3.5"
              >
                Sign in
              </Link>
              <form action={tryDemo}>
                <Button type="submit" variant="outline" size="sm" className="px-2.5 sm:px-4">
                  Try the demo
                </Button>
              </form>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
