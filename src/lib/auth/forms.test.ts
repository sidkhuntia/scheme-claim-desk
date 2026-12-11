import { describe, expect, it } from "vitest";
import { authErrorKey, authErrorMessage, signInSchema, signUpSchema } from "./forms";

describe("authErrorKey", () => {
  it("maps the backend's codes", () => {
    expect(authErrorKey("INVALID_EMAIL_OR_PASSWORD", 401)).toBe("wrong_password");
    expect(authErrorKey("USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", 422)).toBe("email_taken");
    expect(authErrorKey("PASSWORD_TOO_SHORT", 400)).toBe("password_short");
    expect(authErrorKey("SOMETHING_ELSE", 500)).toBe("unknown");
  });

  it("treats a 429 as a rate limit whatever the code", () => {
    expect(authErrorKey("over_request_rate_limit", 429)).toBe("rate_limited");
    expect(authErrorKey(undefined, 429)).toBe("rate_limited");
  });

  it("treats an unreachable or restarting backend as unreachable", () => {
    expect(authErrorKey(undefined, 0)).toBe("unreachable");
    expect(authErrorKey("DATABASE_UNAVAILABLE", 503)).toBe("unreachable");
  });
});

describe("authErrorMessage", () => {
  it("shows the wait time on a rate limit when known", () => {
    expect(authErrorMessage("rate_limited", 30)).toContain("30 seconds");
    expect(authErrorMessage("rate_limited")).toContain("a minute");
  });

  it("returns nothing for an unknown key, so a tampered URL shows no message", () => {
    expect(authErrorMessage("<script>")).toBeNull();
    expect(authErrorMessage(undefined)).toBeNull();
  });
});

describe("credential schemas", () => {
  it("normalises the email", () => {
    expect(signInSchema.parse({ email: "  A@Example.COM ", password: "x" }).email).toBe("a@example.com");
  });

  it("rejects a bad email and a short sign-up password", () => {
    expect(signInSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: "a@b.co", password: "long enough" }).success).toBe(true);
  });
});
