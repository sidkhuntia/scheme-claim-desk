"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Package,
  ReceiptIndianRupee,
} from "lucide-react";
import { cn } from "cn";
import { signOut } from "@/app/(auth)/actions";
import { isNavItemActive, NAV_GROUPS, type NavIcon } from "./nav";

export function WorkspaceNavIcon({ icon, className }: { icon: NavIcon; className?: string }) {
  const iconClass = cn("size-[18px] shrink-0", className);
  switch (icon) {
    case "dashboard":
      return <LayoutDashboard aria-hidden className={iconClass} />;
    case "daily":
      return <ClipboardCheck aria-hidden className={iconClass} />;
    case "results":
      return <ListChecks aria-hidden className={iconClass} />;
    case "claims":
      return <ReceiptIndianRupee aria-hidden className={iconClass} />;
    case "schemes":
      return <FileText aria-hidden className={iconClass} />;
    case "invoices":
      return <FileSpreadsheet aria-hidden className={iconClass} />;
    case "catalogue":
      return <Package aria-hidden className={iconClass} />;
    default: {
      const _exhaustive: never = icon;
      return _exhaustive;
    }
  }
}

export interface WorkspaceNavProps {
  tenantName: string;
  isDemo: boolean;
  userEmail?: string;
}

export interface WorkspaceNavContentProps extends WorkspaceNavProps {
  navLabel: string;
  onNavigate?: () => void;
}

export function WorkspaceNavContent({ tenantName, isDemo, userEmail, navLabel, onNavigate }: WorkspaceNavContentProps) {
  const pathname = usePathname();

  return (
    <>
      <div className="border-b border-line bg-paper/70 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <Building2 aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          <div className="min-w-0">
            <p className="truncate font-sans text-sm font-semibold text-ink" title={tenantName}>
              {tenantName}
            </p>
            {isDemo && <p className="font-sans text-sm text-ink-muted">Demo workspace</p>}
          </div>
        </div>
      </div>

      <nav aria-label={navLabel} className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2.5 font-sans text-sm font-semibold text-ink-muted">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={onNavigate}
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-control px-2.5 font-sans text-sm no-underline transition-[color,background-color] duration-[160ms] ease-[var(--ease-out)]",
                        active
                          ? "bg-stamp-tint font-semibold text-stamp"
                          : "font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink",
                      )}
                    >
                      <WorkspaceNavIcon icon={item.icon} className={active ? "text-stamp" : "text-ink-muted"} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        {userEmail && (
          <p className="truncate px-2.5 pb-2 font-sans text-sm text-ink-muted" title={userEmail}>
            {userEmail}
          </p>
        )}
        <form action={signOut}>
          <button
            type="submit"
            className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 font-sans text-sm font-medium text-ink-muted transition-[color,background-color] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp"
          >
            <LogOut aria-hidden className="size-[18px] shrink-0" />
            <span>Sign out</span>
          </button>
        </form>
      </div>
    </>
  );
}
