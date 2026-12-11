import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CircleX } from "lucide-react";
import { controlClass, labelClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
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
  await requireUser();
  if (await getTenant()) redirect("/dashboard");
  const { error } = await searchParams;
  const message = error ? messages[error] : undefined;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12 sm:px-6 sm:py-20">
      <h1 className="heading">Set up your distributor</h1>
      <p className="mt-2">Schemes, invoices and claims are kept under this name, and only your team can see them.</p>
      {message && (
        <p role="alert" className="mt-6 flex gap-2 font-sans text-violation">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          {message}
        </p>
      )}
      <form action={setUpDistributor} className="mt-6 space-y-5 rounded-sheet border border-line bg-sheet p-4 sm:p-6">
        <div className="space-y-2">
          <label htmlFor="name" className={`${labelClass} block`}>
            Distributor name
          </label>
          <input id="name" name="name" required minLength={2} maxLength={80} autoComplete="organization" className={controlClass} />
        </div>
        <Button type="submit" size="lg" className="w-full">
          Continue
        </Button>
      </form>
    </main>
  );
}
