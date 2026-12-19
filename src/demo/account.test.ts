import { describe, expect, it } from "vitest";
import { isDemoEmail, newDemoCredentials } from "./account";

describe("demo accounts", () => {
  it("makes a different account every time, with a password that is long enough to sign up", () => {
    const a = newDemoCredentials();
    const b = newDemoCredentials();
    expect(a.email).not.toBe(b.email);
    expect(a.password).not.toBe(b.password);
    expect(a.password.length).toBeGreaterThanOrEqual(8);
    expect(isDemoEmail(a.email)).toBe(true);
  });

  it("recognises only the accounts it makes", () => {
    expect(isDemoEmail("demo@scheme-claim-desk.example")).toBe(false);
    expect(isDemoEmail("demo-0123456789ab@example.com")).toBe(false);
    expect(isDemoEmail("x-demo-0123456789ab@scheme-claim-desk.example")).toBe(false);
    expect(isDemoEmail(undefined)).toBe(false);
  });
});
