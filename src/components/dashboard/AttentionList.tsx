import Link from "next/link";
import { AlertTriangle, ArrowRight, CircleX, Clock, FileText } from "lucide-react";
import { Money } from "@/components/desk/Money";
import type { AttentionItem } from "@/workspace/attention";

function icon(item: AttentionItem) {
  switch (item.kind) {
    case "deadline_passed":
    case "disputed":
      return <CircleX aria-hidden className="size-4 text-violation" />;
    case "deadline_soon":
      return <Clock aria-hidden className="size-4 text-check" />;
    case "draft":
      return <FileText aria-hidden className="size-4 text-ink-secondary" />;
    default:
      return <AlertTriangle aria-hidden className="size-4 text-check" />;
  }
}

export function AttentionList({ items }: { items: readonly AttentionItem[] }) {
  return (
    <section aria-labelledby="attention-title" className="panel overflow-hidden">
      <div className="flex items-baseline justify-between gap-2 border-b border-line px-5 py-3 sm:px-6">
        <h2 id="attention-title" className="section-title">
          Needs your attention
        </h2>
        <p className="meta tabular">{items.length === 0 ? "Nothing open" : `${items.length} open`}</p>
      </div>
      {items.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-secondary sm:px-6">No deadlines are close, no discounts differ from the schemes and no draft waits to be filed.</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 shrink-0">{icon(item)}</span>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{item.title}</p>
                  <p className="text-sm text-ink-secondary">{item.detail}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                {item.exposurePaise > 0 && <Money paise={item.exposurePaise} className="text-sm font-semibold" />}
                <Link href={item.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-stamp no-underline hover:underline md:min-h-9">
                  {item.action}
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
