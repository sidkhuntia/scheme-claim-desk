import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CircleX, LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { controlClass, hintClass, labelClass } from "@/components/field-styles";
import { AuthShell } from "@/components/site/AuthShell";
import { Button } from "@/components/ui/button";
import { isDemoEmail } from "@/demo/account";
import { requireUser } from "@/lib/auth/session";
import { getTenant } from "@/lib/tenancy";
import { setUpDistributor } from "./actions";

export const metadata: Metadata = { title: "Set up your distributor | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  invalid_input: "Enter your distributor's name, 2 to 80 characters.",
  failed: "We could not set that up. Try again in a minute.",
};

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  if (await getTenant()) redirect("/dashboard");
  if (isDemoEmail(user.email)) redirect("/?demo=expired");
  const { error } = await searchParams;
  const message = error ? messages[error] : undefined;

  return (
    <AuthShell
      headerAction={
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm" className="text-ink-muted hover:text-ink">
            <LogOut aria-hidden className="size-4" />
            Sign out
          </Button>
        </form>
      }
    >
      <section className="rounded-sheet border border-line bg-sheet p-6 shadow-[var(--shadow-sheet)] sm:p-8">
        <h1 className="heading">Set up your distributor</h1>
        <p className="mt-2 text-ink-muted">
          Schemes, invoices and claims are kept under this name, and only your team can see them.
        </p>

        {message && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-control border border-violation/30 bg-violation-tint px-3.5 py-2.5 font-sans text-sm font-medium text-violation"
          >
            <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <form action={setUpDistributor} className="mt-6 space-y-5">
          <div className="space-y-2">
            <label htmlFor="name" className={`${labelClass} block`}>
              Distributor name
            </label>
            <input
              id="name"
              name="name"
              required
              minLength={2}
              maxLength={80}
              autoComplete="organization"
              aria-describedby="name-hint"
              className={controlClass}
            />
            <p id="name-hint" className={hintClass}>
              Shown on your dashboard and printable claim summaries.
            </p>
          </div>
          <Button type="submit" size="lg" className="w-full">
            Continue
          </Button>
        </form>
      </section>
    </AuthShell>
  );
}
