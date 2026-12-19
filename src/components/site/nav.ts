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
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: "dashboard" },
      { href: "/daily", label: "Daily check", icon: "daily" },
      { href: "/results", label: "Invoice review", icon: "results" },
      { href: "/claims", label: "Claims", icon: "claims" },
    ],
  },
  {
    label: "Data",
    items: [
      { href: "/schemes", label: "Schemes", icon: "schemes" },
      { href: "/invoices", label: "Sales register", icon: "invoices" },
      { href: "/catalogue", label: "Item catalogue", icon: "catalogue" },
    ],
  },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href === "/") return false;
  return pathname.startsWith(`${href}/`);
}

export type Crumb = { label: string; href?: string };

const ITEMS = NAV_GROUPS.flatMap((g) => g.items);

// The trail for the top bar: the section, then what is open inside it. The last crumb has no link.
export function breadcrumbs(pathname: string): Crumb[] {
  const item = ITEMS.find((i) => isNavItemActive(pathname, i.href));
  if (!item) return [];
  const rest = pathname.slice(item.href.length).split("/").filter(Boolean);
  if (rest.length === 0) return [{ label: item.label }];
  const trail: Crumb[] = [{ label: item.label, href: item.href }];
  if (item.href === "/claims") {
    trail.push(rest[1] === "summary" ? { label: "Claim", href: `/claims/${rest[0]}` } : { label: "Claim" });
    if (rest[1] === "summary") trail.push({ label: "Summary" });
  } else if (item.href === "/schemes") {
    trail.push({ label: "Review scheme" });
  } else {
    trail.push({ label: rest[rest.length - 1] });
  }
  return trail;
}

// A count beside a link is shown only when it is above zero and was read from stored records.
export type NavCounts = Partial<Record<NavIcon, number>>;
