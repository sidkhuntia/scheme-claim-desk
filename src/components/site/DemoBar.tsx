import { Download, RotateCcw } from "lucide-react";
import { resetDemoAction } from "@/app/demo/actions";
import { Button } from "@/components/ui/button";

const FILES: readonly (readonly [href: string, label: string])[] = [
  ["/samples/circulars/sunrise-dec-slab.pdf", "Scheme circular (PDF)"],
  ["/samples/circulars/kiran-dishwash-q4.jpg", "Circular photo (JPG)"],
  ["/samples/daily-check-28-dec.csv", "Today's invoices (CSV)"],
  ["/samples/sales-register-dec.xlsx", "Sales register (Excel)"],
];

export function DemoBar() {
  return (
    <div
      role="region"
      aria-label="Demo workspace controls"
      className="border-b border-line bg-surface-subtle/90 px-4 py-2.5 font-sans text-sm sm:px-6 print:hidden"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
          <p className="font-semibold text-ink">Demo with sample distributor data.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-muted">
            <span>Sample files:</span>
            {FILES.map(([href, label]) => (
              <a
                key={href}
                href={href}
                download
                className="inline-flex items-center gap-1 font-medium text-stamp no-underline hover:underline"
              >
                <Download aria-hidden className="size-3.5 shrink-0" />
                <span>{label}</span>
              </a>
            ))}
          </div>
        </div>
        <form action={resetDemoAction} className="shrink-0">
          <Button type="submit" variant="outline" size="sm">
            <RotateCcw aria-hidden className="size-3.5" />
            Reset the demo
          </Button>
        </form>
      </div>
    </div>
  );
}
