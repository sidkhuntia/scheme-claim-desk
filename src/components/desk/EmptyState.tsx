import type { ReactNode } from "react";
import { cn } from "cn";

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "rounded-sheet border border-line bg-sheet px-6 py-10 text-center shadow-[var(--shadow-sheet)] sm:px-8",
        className,
      )}
    >
      {icon && (
        <div className="mx-auto mb-3.5 flex size-11 items-center justify-center rounded-control bg-surface-subtle text-ink-muted">
          {icon}
        </div>
      )}
      <h2 className="font-sans text-base font-semibold text-ink">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-md font-sans text-sm text-ink-muted">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
