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
      className={cn("inline-flex shrink-0 items-center justify-center rounded-control bg-stamp text-sheet", dimensions)}
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-[18px]">
        <path d="M6 7.5h12M6 12h12M6 16.5h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function BrandMark({ href, showWordmark = true, size = "md", className }: BrandMarkProps) {
  const wordmarkClass =
    size === "sm"
      ? "min-w-0 truncate font-sans text-sm font-semibold tracking-[-0.01em] text-ink sm:text-base"
      : "min-w-0 truncate font-sans text-lg font-semibold tracking-[-0.015em] text-ink";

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
