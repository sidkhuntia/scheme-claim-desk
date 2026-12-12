import Link from "next/link";
import { cn } from "cn";

export interface BrandMarkProps {
  href?: string;
  showWordmark?: boolean;
  size?: "sm" | "md";
  className?: string;
}

function LedgerEmblem({ size }: { size: "sm" | "md" }) {
  const dimensions = size === "sm" ? "size-7" : "size-8";
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-sm bg-stamp text-sheet shadow-xs",
        dimensions,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-[18px]">
        <rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" strokeWidth="1.75" opacity="0.35" />
        <path d="M7.5 9H16.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M7.5 12.5H13.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <rect x="7" y="15" width="10" height="2.75" rx="0.75" fill="var(--highlighter)" />
      </svg>
    </span>
  );
}

export function BrandMark({ href, showWordmark = true, size = "md", className }: BrandMarkProps) {
  const wordmarkClass =
    size === "sm"
      ? "min-w-0 truncate font-sans text-sm font-extrabold tracking-[-0.025em] text-ink sm:text-base"
      : "min-w-0 truncate font-sans text-lg font-extrabold tracking-[-0.03em] text-ink";

  const gapClass = size === "sm" ? "gap-2" : "gap-2.5";

  const content = (
    <>
      <LedgerEmblem size={size} />
      {showWordmark && <span className={wordmarkClass}>Scheme Claim Desk</span>}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label={showWordmark ? undefined : "Scheme Claim Desk"}
        className={cn("inline-flex min-h-11 items-center no-underline", gapClass, className)}
      >
        {content}
      </Link>
    );
  }

  return <span className={cn("inline-flex items-center", gapClass, className)}>{content}</span>;
}
