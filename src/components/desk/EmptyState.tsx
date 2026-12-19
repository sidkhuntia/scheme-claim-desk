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
    <div className={cn("panel px-6 py-10 text-center sm:px-8", className)}>
      {icon && (
        <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-control bg-surface-subtle text-ink-secondary">
          {icon}
        </div>
      )}
      <h2 className="section-title text-ink">{title}</h2>
      <p className="mx-auto mt-1 max-w-md font-sans text-sm text-ink-secondary">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
