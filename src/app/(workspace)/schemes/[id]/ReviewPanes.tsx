"use client";

import { useEffect, useState, type ReactNode } from "react";

type Pane = "fields" | "circular";

// Two panes side by side from lg. On a phone they are tabs, and following a "Show in circular"
// link opens the circular tab before it scrolls to the quotation.
export function ReviewPanes({ fields, circular }: { fields: ReactNode; circular: ReactNode }) {
  const [pane, setPane] = useState<Pane>("fields");

  useEffect(() => {
    const open = (hash: string) => {
      if (!hash.startsWith("#quote-")) return;
      setPane("circular");
      requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" }));
    };
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#quote-"]');
      if (link) open(link.getAttribute("href") ?? "");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const tab = (id: Pane, label: string) => (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={pane === id}
      aria-controls={`pane-${id}`}
      onClick={() => setPane(id)}
      className={`min-h-11 flex-1 cursor-pointer border-b-2 px-3 font-sans text-sm transition-[color,border-color] duration-[160ms] ${
        pane === id ? "border-stamp font-semibold text-stamp" : "border-transparent text-ink-secondary"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div role="tablist" aria-label="Review panes" className="mb-4 flex border-b border-line lg:hidden">
        {tab("fields", "Fields")}
        {tab("circular", "Circular")}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div
          id="pane-fields"
          role="tabpanel"
          aria-labelledby="tab-fields"
          className={`${pane === "fields" ? "" : "hidden"} min-w-0 space-y-6 lg:block`}
        >
          {fields}
        </div>
        <div
          id="pane-circular"
          role="tabpanel"
          aria-labelledby="tab-circular"
          className={`${pane === "circular" ? "" : "hidden"} min-w-0 lg:sticky lg:top-[calc(var(--topbar-height,60px)+5rem)] lg:block`}
        >
          {circular}
        </div>
      </div>
    </div>
  );
}
