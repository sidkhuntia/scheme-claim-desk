import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1),
});

export const signUpSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
  name: z.string().trim().max(80).optional(),
});

export type AuthErrorKey =
  | "invalid_input"
  | "wrong_password"
  | "email_taken"
  | "password_short"
  | "rate_limited"
  | "unreachable"
  | "unknown";

export function authErrorKey(code: string | undefined, status: number | undefined): AuthErrorKey {
  if (status === 429 || code === "over_request_rate_limit") return "rate_limited";
  if (status === 0 || status === 502 || status === 503 || code === "DATABASE_UNAVAILABLE") return "unreachable";
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "wrong_password";
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
    case "USER_ALREADY_EXISTS":
      return "email_taken";
    case "PASSWORD_TOO_SHORT":
      return "password_short";
    default:
      return "unknown";
  }
}

export function authErrorMessage(key: string | undefined, retryAfter?: number): string | null {
  switch (key) {
    case "invalid_input":
      return "Enter a valid email address and a password of at least 8 characters.";
    case "wrong_password":
      return "That email and password don't match. Check them and try again.";
    case "email_taken":
      return "An account with this email already exists. Sign in instead.";
    case "password_short":
      return "Use a password of at least 8 characters.";
    case "rate_limited":
      return retryAfter
        ? `Too many attempts. Try again in ${retryAfter} seconds.`
        : "Too many attempts. Wait a minute and try again.";
    case "unreachable":
      return "We can't reach the sign-in service right now. Try again in a minute.";
    case "unknown":
      return "Something went wrong. Try again.";
    default:
      return null;
  }
}
