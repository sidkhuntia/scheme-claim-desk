import { describe, expect, it } from "vitest";
import { isNavItemActive, NAV_GROUPS } from "./nav";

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
  it("covers all seven workspace routes across four workflow groups", () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual([
      "Overview",
      "Daily desk",
      "Month-end claims",
      "Setup & records",
    ]);
    const hrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs).toEqual([
      "/dashboard",
      "/daily",
      "/results",
      "/claims",
      "/schemes",
      "/invoices",
      "/catalogue",
    ]);
  });
});
