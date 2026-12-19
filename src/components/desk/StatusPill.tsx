import { AlertTriangle, CheckCircle2, CircleX, Clock, UserCheck } from "lucide-react";
import { cn } from "cn";

export type StatusTone = "ok" | "check" | "violation" | "neutral" | "stamp";
export type StatusIcon = "check" | "alert" | "error" | "user" | "clock";

export interface StatusPillProps {
  tone: StatusTone;
  label: string;
  icon?: StatusIcon;
  className?: string;
}

const TONE_CLASSES = {
  ok: "border-ok/25 bg-ok-tint text-ok",
  check: "border-check/25 bg-check-tint text-check",
  violation: "border-violation/25 bg-violation-tint text-violation",
  neutral: "border-line-strong bg-na-tint text-na",
  stamp: "border-stamp/25 bg-stamp-tint text-stamp",
} satisfies Record<StatusTone, string>;

function renderStatusIcon(icon: StatusIcon) {
  switch (icon) {
    case "check":
      return <CheckCircle2 aria-hidden className="size-4 shrink-0" />;
    case "alert":
      return <AlertTriangle aria-hidden className="size-4 shrink-0" />;
    case "error":
      return <CircleX aria-hidden className="size-4 shrink-0" />;
    case "user":
      return <UserCheck aria-hidden className="size-4 shrink-0" />;
    case "clock":
      return <Clock aria-hidden className="size-4 shrink-0" />;
    default: {
      const _exhaustive: never = icon;
      return _exhaustive;
    }
  }
}

// Status is always text, and an icon where the tone alone could be missed. Sentence case.
export function StatusPill({ tone, label, icon, className }: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-control border px-2 py-1 font-sans text-xs leading-none font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {icon && renderStatusIcon(icon)}
      <span>{label}</span>
    </span>
  );
}
