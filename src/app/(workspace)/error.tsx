"use client";

import Link from "next/link";
import { useEffect } from "react";
import { CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";

// A page in the workspace could not load. The distributor's data is untouched; the page can be retried.
export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6">
      <div role="alert" className="panel space-y-3 p-6">
        <CircleX aria-hidden className="size-6 text-violation" />
        <h1 className="heading">This page could not load</h1>
        <p className="text-sm text-ink-secondary">
          Your records were not changed. Try again; if it keeps failing, go back to the overview.
          {error.digest && <span className="tabular block pt-1 text-xs text-ink-faint">Reference {error.digest}</span>}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" size="lg" className="md:h-[38px]" onClick={reset}>
            Try again
          </Button>
          <Button asChild variant="outline" size="lg" className="md:h-[38px]">
            <Link href="/dashboard">Back to overview</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
