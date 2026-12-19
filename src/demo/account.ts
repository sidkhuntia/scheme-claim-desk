import { randomBytes } from "node:crypto";

// Every browser that opens the demo gets its own account and its own sample distributor, so one
// visitor's changes or reset never reach another's. The account is made on the spot, its password
// is never kept, and the browser's session is the only way back in.
export const DEMO_EMAIL_DOMAIN = "scheme-claim-desk.example";
const DEMO_EMAIL = new RegExp(`^demo-[0-9a-f]{12}@${DEMO_EMAIL_DOMAIN.replaceAll(".", "\\.")}$`);

// A demo workspace nobody has started or reset for this long is removed on the next demo start.
export const DEMO_TTL_HOURS = 72;

export const isDemoEmail = (email: string | undefined | null): boolean => !!email && DEMO_EMAIL.test(email);

export function newDemoCredentials(): { email: string; password: string } {
  return {
    email: `demo-${randomBytes(6).toString("hex")}@${DEMO_EMAIL_DOMAIN}`,
    password: randomBytes(24).toString("base64url"),
  };
}
