"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { BrandMark } from "@/components/desk/BrandMark";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-lg flex-col justify-center px-4 py-12 sm:px-6">
      <div className="mb-6">
        <BrandMark href="/" size="sm" />
      </div>
      <section className="rounded-sheet border border-line bg-sheet p-6 shadow-[var(--shadow-sheet)] sm:p-8">
        <div className="inline-flex size-10 items-center justify-center rounded-control bg-violation-tint text-violation">
          <AlertCircle aria-hidden className="size-5" />
        </div>
        <h1 className="heading mt-4">Something went wrong</h1>
        <p className="mt-2.5 text-ink-muted">
          Nothing you entered was lost. Try again, and if it keeps happening, come back in a few minutes.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => retry()}>
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
