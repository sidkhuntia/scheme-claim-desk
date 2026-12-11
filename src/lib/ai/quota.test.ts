import { describe, expect, it } from "vitest";

// quota.ts imports server-only code through admin.ts; the pure part is checked here.
import { vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin", () => ({ adminClient: () => ({}) }));

const { interpretQuota } = await import("./quota");

describe("interpretQuota", () => {
  it("allows only an explicit ok", () => {
    expect(interpretQuota("ok")).toEqual({ ok: true });
    expect(interpretQuota("user_limit")).toEqual({ ok: false, reason: "user_limit" });
    expect(interpretQuota("global_limit")).toEqual({ ok: false, reason: "global_limit" });
  });

  it("fails closed on anything else", () => {
    for (const odd of [null, undefined, 1, true, "OK", {}, ""]) {
      expect(interpretQuota(odd)).toEqual({ ok: false, reason: "unavailable" });
    }
  });
});
