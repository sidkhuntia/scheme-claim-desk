export type NavIcon =
  | "dashboard"
  | "daily"
  | "results"
  | "claims"
  | "schemes"
  | "invoices"
  | "catalogue";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
}

export interface NavGroup {
  label: string;
  items: readonly NavItem[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }],
  },
  {
    label: "Daily desk",
    items: [
      { href: "/daily", label: "Daily check", icon: "daily" },
      { href: "/results", label: "Results", icon: "results" },
    ],
  },
  {
    label: "Month-end claims",
    items: [{ href: "/claims", label: "Claims", icon: "claims" }],
  },
  {
    label: "Setup & records",
    items: [
      { href: "/schemes", label: "Schemes", icon: "schemes" },
      { href: "/invoices", label: "Invoices", icon: "invoices" },
      { href: "/catalogue", label: "Catalogue", icon: "catalogue" },
    ],
  },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href === "/") return false;
  return pathname.startsWith(`${href}/`);
}
