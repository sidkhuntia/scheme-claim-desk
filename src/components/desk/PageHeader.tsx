import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "cn";

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  backLink?: {
    href: string;
    label: string;
  };
  status?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, backLink, status, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("space-y-2", className)}>
      {backLink && (
        <Link
          href={backLink.href}
          className="inline-flex min-h-8 items-center gap-1.5 font-sans text-sm font-medium text-ink-secondary no-underline hover:text-stamp"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span>{backLink.label}</span>
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="heading text-ink">{title}</h1>
            {status}
          </div>
          {description && <p className="max-w-3xl font-sans text-sm text-ink-secondary">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
