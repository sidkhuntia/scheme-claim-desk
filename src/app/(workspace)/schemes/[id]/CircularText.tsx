import { Fragment } from "react";
import { locateQuote, searchablePages } from "@/lib/clause/verify";
import type { ExtractedDocument } from "@/lib/clause/types";
import type { Draft } from "@/intake/draft";
import type { FieldKey } from "@/intake/fields";

type Mark = { key: FieldKey; also: FieldKey[]; start: number; end: number };

// The circular's text with each field's quote marked where it sits, so the person reads the
// value and the words it came from side by side.
export function CircularText({ document, draft }: { document: ExtractedDocument; draft: Draft }) {
  const marks = new Map<number, Mark[]>();
  for (const [key, field] of Object.entries(draft.fields) as [FieldKey, NonNullable<Draft["fields"][FieldKey]>][]) {
    const found = locateQuote(field.quote, document);
    if (!found.found) continue;
    const list = marks.get(found.span.page) ?? [];
    list.push({ key, also: [], start: found.span.start, end: found.span.end });
    marks.set(found.span.page, list);
  }

  const pages = searchablePages(document);

  return (
    <div className="divide-y divide-line">
      {pages.map((page, index) => {
        const parts: { text: string; mark?: Mark }[] = [];
        let at = 0;
        let last: Mark | undefined;
        for (const m of (marks.get(page.page) ?? []).sort((a, b) => a.start - b.start)) {
          // A quote inside or overlapping an earlier one shares that mark, so every field can still link to it.
          if (m.start < at) {
            last?.also.push(m.key);
            continue;
          }
          last = m;
          if (m.start > at) parts.push({ text: page.text.slice(at, m.start) });
          parts.push({ text: page.text.slice(m.start, m.end), mark: m });
          at = m.end;
        }
        if (at < page.text.length) parts.push({ text: page.text.slice(at) });

        return (
          <section
            key={page.page}
            aria-label={`Page ${page.page}`}
            className={index === 0 ? "pb-5 last:pb-0" : "py-5 last:pb-0"}
          >
            <h3 className="tabular font-sans text-sm font-semibold text-ink-muted">Page {page.page}</h3>
            <p className="mt-2 font-serif text-base leading-relaxed whitespace-pre-wrap text-ink">
              {parts.map((p, i) =>
                p.mark ? (
                  <mark
                    key={i}
                    id={`quote-${p.mark.key}`}
                    className="quote-verified scroll-mt-6 rounded-xs bg-transparent text-ink target:ring-2 target:ring-stamp/60"
                  >
                    {p.mark.also.map((k) => (
                      <span key={k} id={`quote-${k}`} className="scroll-mt-6" />
                    ))}
                    {p.text}
                  </mark>
                ) : (
                  <Fragment key={i}>{p.text}</Fragment>
                ),
              )}
            </p>
          </section>
        );
      })}
    </div>
  );
}
