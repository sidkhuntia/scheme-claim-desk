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
  ok: "border-ok/20 bg-ok-tint text-ok",
  check: "border-check/20 bg-check-tint text-check",
  violation: "border-violation/20 bg-violation-tint text-violation",
  neutral: "border-line bg-na-tint text-na",
  stamp: "border-stamp/20 bg-stamp-tint text-stamp",
} satisfies Record<StatusTone, string>;

function renderStatusIcon(icon: StatusIcon) {
  switch (icon) {
    case "check":
      return <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />;
    case "alert":
      return <AlertTriangle aria-hidden className="size-3.5 shrink-0" />;
    case "error":
      return <CircleX aria-hidden className="size-3.5 shrink-0" />;
    case "user":
      return <UserCheck aria-hidden className="size-3.5 shrink-0" />;
    case "clock":
      return <Clock aria-hidden className="size-3.5 shrink-0" />;
    default: {
      const _exhaustive: never = icon;
      return _exhaustive;
    }
  }
}

export function StatusPill({ tone, label, icon, className }: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-sans text-sm leading-none font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {icon && renderStatusIcon(icon)}
      <span>{label}</span>
    </span>
  );
}
