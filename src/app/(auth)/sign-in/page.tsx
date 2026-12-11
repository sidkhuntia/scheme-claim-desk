import type { Metadata } from "next";
import Link from "next/link";
import { CircleX } from "lucide-react";
import { controlClass, labelClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth/forms";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Sign in | Scheme Claim Desk" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; retry?: string }>;
}) {
  const { error, retry } = await searchParams;
  const message = authErrorMessage(error, Number(retry) || undefined);

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12 sm:px-6 sm:py-20">
      <h1 className="heading">Sign in</h1>
      <p className="mt-2">Pick up your claims where you left them.</p>

      {message && (
        <p role="alert" className="mt-6 flex gap-2 font-sans text-violation">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          {message}
        </p>
      )}

      <form action={signIn} className="mt-6 space-y-5 rounded-sheet border border-line bg-sheet p-4 sm:p-6">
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
            autoComplete="current-password"
            required
            className={controlClass}
          />
        </div>
        <Button type="submit" size="lg" className="w-full">
          Sign in
        </Button>
      </form>

      <p className="mt-6 font-sans">
        New here?{" "}
        <Link href="/sign-up" className="text-stamp">
          Create an account
        </Link>
      </p>
    </main>
  );
}
