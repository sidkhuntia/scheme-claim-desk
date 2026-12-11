import { resetDemoAction } from "@/app/demo/actions";
import { Button } from "@/components/ui/button";

const FILES: [string, string][] = [
  ["/samples/circulars/sunrise-dec-slab.pdf", "A scheme circular (PDF)"],
  ["/samples/circulars/kiran-dishwash-q4.jpg", "A circular photo"],
  ["/samples/daily-check-28-dec.csv", "Today's invoices"],
  ["/samples/sales-register-dec.xlsx", "A sales register (Excel)"],
];

export function DemoBar() {
  return (
    <div className="border-b border-line bg-sheet px-4 py-2 font-sans text-sm sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-1">
        <p className="font-semibold">Demo with invented data.</p>
        <p className="flex flex-wrap gap-x-4 text-ink-muted">
          Try these files:
          {FILES.map(([href, label]) => (
            <a key={href} href={href} download className="text-stamp">
              {label}
            </a>
          ))}
        </p>
        <form action={resetDemoAction} className="sm:ml-auto">
          <Button type="submit" variant="outline" size="sm">
            Reset the demo
          </Button>
        </form>
      </div>
    </div>
  );
}
