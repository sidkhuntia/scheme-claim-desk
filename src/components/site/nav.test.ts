import { describe, expect, it } from "vitest";
import { breadcrumbs, isNavItemActive, NAV_GROUPS } from "./nav";

describe("isNavItemActive", () => {
  it("matches exact routes", () => {
    expect(isNavItemActive("/dashboard", "/dashboard")).toBe(true);
    expect(isNavItemActive("/schemes", "/schemes")).toBe(true);
    expect(isNavItemActive("/claims", "/claims")).toBe(true);
  });

  it("matches nested detail routes under the same segment", () => {
    expect(isNavItemActive("/schemes/ver-123", "/schemes")).toBe(true);
    expect(isNavItemActive("/claims/clm-456", "/claims")).toBe(true);
    expect(isNavItemActive("/claims/clm-456/summary", "/claims")).toBe(true);
  });

  it("does not match partial prefix collisions or unrelated routes", () => {
    expect(isNavItemActive("/schemes-extra", "/schemes")).toBe(false);
    expect(isNavItemActive("/daily", "/dashboard")).toBe(false);
    expect(isNavItemActive("/dashboard", "/")).toBe(false);
  });
});

describe("NAV_GROUPS", () => {
  it("uses the specified groups, labels and unchanged URLs", () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(["Workspace", "Data"]);
    expect(NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.label, i.href]))).toEqual([
      ["Overview", "/dashboard"],
      ["Daily check", "/daily"],
      ["Invoice review", "/results"],
      ["Claims", "/claims"],
      ["Schemes", "/schemes"],
      ["Sales register", "/invoices"],
      ["Item catalogue", "/catalogue"],
    ]);
  });
});

describe("breadcrumbs", () => {
  it("shows only the section on a top level page", () => {
    expect(breadcrumbs("/results")).toEqual([{ label: "Invoice review" }]);
  });
  it("links back from a claim and its printable summary", () => {
    expect(breadcrumbs("/claims/abc")).toEqual([{ label: "Claims", href: "/claims" }, { label: "Claim" }]);
    expect(breadcrumbs("/claims/abc/summary")).toEqual([
      { label: "Claims", href: "/claims" },
      { label: "Claim", href: "/claims/abc" },
      { label: "Summary" },
    ]);
  });
  it("names a scheme review", () => {
    expect(breadcrumbs("/schemes/xyz")).toEqual([{ label: "Schemes", href: "/schemes" }, { label: "Review scheme" }]);
  });
  it("is empty outside the workspace", () => {
    expect(breadcrumbs("/sign-in")).toEqual([]);
  });
});
