import type { Metadata } from "next";
import Link from "next/link";
import { CircleX } from "lucide-react";
import { controlClass, hintClass, labelClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth/forms";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Create an account | Scheme Claim Desk" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; retry?: string }>;
}) {
  const { error, retry } = await searchParams;
  const message = authErrorMessage(error, Number(retry) || undefined);

  return (
    <section className="rounded-sheet border border-line bg-sheet p-6 shadow-[var(--shadow-sheet)] sm:p-8">
      <h1 className="heading">Create an account</h1>
      <p className="mt-2 text-ink-muted">An account keeps your distributor&apos;s data private to your team.</p>

      {message && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-control border border-violation/30 bg-violation-tint px-3.5 py-2.5 font-sans text-sm font-medium text-violation"
        >
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <form action={signUp} className="mt-6 space-y-5">
        <div className="space-y-2">
          <label htmlFor="name" className={`${labelClass} block`}>
            Name <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <input id="name" name="name" autoComplete="name" className={controlClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="email" className={`${labelClass} block`}>
            Email
          </label>
          <input id="email" name="email" type="email" autoComplete="email" required className={controlClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="password" className={`${labelClass} block`}>
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-describedby="password-hint"
            className={controlClass}
          />
          <p id="password-hint" className={hintClass}>
            At least 8 characters.
          </p>
        </div>
        <Button type="submit" size="lg" className="w-full">
          Create account
        </Button>
      </form>

      <div className="mt-6 border-t border-line pt-5">
        <p className="font-sans text-sm text-ink-muted">
          Already registered?{" "}
          <Link href="/sign-in" className="font-semibold text-stamp">
            Sign in
          </Link>
        </p>
      </div>
    </section>
  );
}
