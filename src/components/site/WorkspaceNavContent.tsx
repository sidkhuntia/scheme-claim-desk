"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  Download,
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
import { isNavItemActive, NAV_GROUPS, type NavCounts, type NavIcon } from "./nav";
import { ResetDemoButton } from "./ResetDemoButton";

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

export const SAMPLE_FILES: readonly (readonly [href: string, label: string])[] = [
  ["/samples/circulars/sunrise-dec-slab.pdf", "Scheme circular (PDF)"],
  ["/samples/circulars/kiran-dishwash-q4.jpg", "Circular photo (JPG)"],
  ["/samples/daily-check-28-dec.csv", "Today's invoices (CSV)"],
  ["/samples/sales-register-dec.xlsx", "Sales register (Excel)"],
  ["/samples/item-master.csv", "Item master (CSV)"],
];

export interface WorkspaceNavProps {
  tenantName: string;
  isDemo: boolean;
  userEmail?: string;
  counts?: NavCounts;
}

export interface WorkspaceNavContentProps extends WorkspaceNavProps {
  navLabel: string;
  onNavigate?: () => void;
}

const itemClass = (active: boolean) =>
  cn(
    "flex min-h-11 items-center gap-2.5 rounded-control px-2.5 font-sans text-sm no-underline transition-[color,background-color] duration-[140ms] ease-[var(--ease-out)] lg:min-h-9",
    active ? "bg-stamp-tint font-semibold text-stamp" : "font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink",
  );

export function WorkspaceNavContent({ tenantName, isDemo, userEmail, counts = {}, navLabel, onNavigate }: WorkspaceNavContentProps) {
  const pathname = usePathname();

  return (
    <>
      <div className="border-b border-line px-4 py-3">
        <p className="truncate font-sans text-sm font-semibold text-ink" title={tenantName}>
          {tenantName}
        </p>
        <p className="font-sans text-xs text-ink-faint">{isDemo ? "Sample workspace" : "Distributor workspace"}</p>
      </div>

      <nav aria-label={navLabel} className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2.5 font-sans text-xs font-semibold text-ink-faint">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                const count = counts[item.icon];
                return (
                  <li key={item.href}>
                    <Link href={item.href} aria-current={active ? "page" : undefined} onClick={onNavigate} className={itemClass(active)}>
                      <WorkspaceNavIcon icon={item.icon} className={active ? "text-stamp" : "text-ink-faint"} />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {count !== undefined && count > 0 && (
                        <span className="tabular text-xs font-semibold text-ink-secondary">
                          {count.toLocaleString("en-IN")}
                          <span className="sr-only"> need attention</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {isDemo && (
          <details className="group px-0.5">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-control px-2 font-sans text-sm font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink lg:min-h-9 [&::-webkit-details-marker]:hidden">
              <Download aria-hidden className="size-[18px] shrink-0 text-ink-faint" />
              <span>Sample files</span>
            </summary>
            <ul className="mt-1 space-y-0.5 border-l border-line pl-2.5">
              {SAMPLE_FILES.map(([href, label]) => (
                <li key={href}>
                  <a
                    href={href}
                    download
                    className="flex min-h-9 items-center rounded-control px-2 font-sans text-xs font-medium text-ink-secondary no-underline hover:bg-surface-subtle hover:text-ink"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        {isDemo && <ResetDemoButton />}
      </nav>

      <div className="border-t border-line p-3">
        {userEmail && (
          <p className="truncate px-2.5 pb-1 font-sans text-xs text-ink-faint" title={userEmail}>
            {userEmail}
          </p>
        )}
        <form action={signOut}>
          <button
            type="submit"
            className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 font-sans text-sm font-medium text-ink-secondary transition-[color,background-color] duration-[140ms] ease-[var(--ease-out)] hover:bg-surface-subtle hover:text-ink lg:min-h-9"
          >
            <LogOut aria-hidden className="size-[18px] shrink-0 text-ink-faint" />
            <span>Sign out</span>
          </button>
        </form>
      </div>
    </>
  );
}
