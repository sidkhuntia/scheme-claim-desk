import type { Metadata } from "next";
import Link from "next/link";
import { CircleX } from "lucide-react";
import { controlClass, labelClass } from "@/components/field-styles";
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
    <main className="mx-auto w-full max-w-md px-4 py-12 sm:px-6 sm:py-20">
      <h1 className="heading">Create an account</h1>
      <p className="mt-2">An account keeps your distributor&apos;s data private to your team.</p>

      {message && (
        <p role="alert" className="mt-6 flex gap-2 font-sans text-violation">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          {message}
        </p>
      )}

      <form action={signUp} className="mt-6 space-y-5 rounded-sheet border border-line bg-sheet p-4 sm:p-6">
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
          <p id="password-hint" className="font-sans text-sm text-ink-muted">
            At least 8 characters.
          </p>
        </div>
        <Button type="submit" size="lg" className="w-full">
          Create account
        </Button>
      </form>

      <p className="mt-6 font-sans">
        Already registered?{" "}
        <Link href="/sign-in" className="text-stamp">
          Sign in
        </Link>
      </p>
    </main>
  );
}
