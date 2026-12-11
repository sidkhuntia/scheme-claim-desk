import "server-only";
import { authErrorKey, type AuthErrorKey } from "./forms";
import { backendEnv } from "./env";

export type SessionCookie = {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    path: "/";
    maxAge?: number;
  };
};

export type AuthResult =
  | { ok: true; cookie: SessionCookie }
  | { ok: false; error: AuthErrorKey; retryAfter?: number };

async function post(path: string, body: unknown, extra?: Record<string, string>) {
  const { url, publishableKey } = backendEnv();
  try {
    return await fetch(`${url}/auth/${path}`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        "content-type": "application/json",
        origin: new URL(url).origin,
        ...extra,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return null;
  }
}

async function failure(answer: Response | null): Promise<AuthResult> {
  if (!answer) return { ok: false, error: "unreachable" };
  const body = (await answer.json().catch(() => ({}))) as { code?: string };
  const wait = Number(answer.headers.get("x-retry-after") ?? answer.headers.get("retry-after"));
  return {
    ok: false,
    error: authErrorKey(body.code, answer.status),
    retryAfter: Number.isFinite(wait) && wait > 0 ? wait : undefined,
  };
}

// The backend's session cookie is `amplifygen3.session_token` locally and
// `__Host-amplifygen3.session_token` when deployed; the answer says which. A deployed backend
// first sends empty variants with Max-Age=0, so take the one that has a value.
function sessionCookie(answer: Response): SessionCookie | null {
  for (const line of answer.headers.getSetCookie()) {
    const [pair, ...attributes] = line.split(";");
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1);
    if (!name.endsWith("amplifygen3.session_token") || !value) continue;
    const maxAge = Number(
      attributes.find((a) => a.trim().toLowerCase().startsWith("max-age="))?.split("=")[1],
    );
    return {
      name,
      // Next.js encodes the value again when it sets the cookie
      value: decodeURIComponent(value),
      options: {
        httpOnly: true,
        secure: name.startsWith("__"),
        sameSite: "lax",
        path: "/",
        maxAge: maxAge > 0 ? maxAge : undefined,
      },
    };
  }
  return null;
}

export async function signInOnServer(email: string, password: string): Promise<AuthResult> {
  const answer = await post("sign-in/email", { email, password });
  if (!answer?.ok) return failure(answer);
  const cookie = sessionCookie(answer);
  return cookie ? { ok: true, cookie } : { ok: false, error: "unknown" };
}

export async function signUpOnServer(
  email: string,
  password: string,
  name: string,
): Promise<AuthResult> {
  const answer = await post("sign-up/email", { email, password, name });
  if (!answer?.ok) return failure(answer);
  return signInOnServer(email, password);
}

export async function signOutOnServer(sessionCookies: { name: string; value: string }[]) {
  const header = sessionCookies.map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; ");
  await post("sign-out", {}, header ? { cookie: header } : undefined);
}
