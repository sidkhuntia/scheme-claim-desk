import { cn } from "cn";
import { formatInr, formatSignedInr } from "@/lib/format";

// A rupee amount: tabular figures, right-aligned by the caller's cell. `signed` shows + or - and
// colours a variance (too much given is red, too little is amber); otherwise the amount is plain.
export function Money({
  paise,
  signed = false,
  fixed = false,
  tone,
  className,
}: {
  paise: number;
  signed?: boolean;
  // Two decimals always, for a table column.
  fixed?: boolean;
  tone?: "ok" | "violation" | "check" | "muted";
  className?: string;
}) {
  const colour =
    tone === "ok"
      ? "text-ok"
      : tone === "violation"
        ? "text-violation"
        : tone === "check"
          ? "text-check"
          : tone === "muted"
            ? "text-ink-secondary"
            : signed
              ? paise > 0
                ? "text-violation"
                : paise < 0
                  ? "text-check"
                  : "text-ink-secondary"
              : "text-ink";
  return <span className={cn("tabular whitespace-nowrap", colour, className)}>{signed ? formatSignedInr(paise, fixed) : formatInr(paise, fixed)}</span>;
}
