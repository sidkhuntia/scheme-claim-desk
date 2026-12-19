import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { backendEnv } from "./env";

export type SessionUser = {
  id: string;
  email: string | undefined;
  name: string | undefined;
  accessToken: string;
};

export const SIGN_IN_PATH = "/sign-in";

// Not cached: for a server action that sets the session cookie and then needs the user it made.
export async function readSessionUser(): Promise<SessionUser | null> {
  const { url, publishableKey } = backendEnv();
  const auth = createServerAuth({
    baseUrl: `${url}/auth`,
    publishableKey,
    cookies: await cookies(),
  });
  const { data } = await auth.getSession();
  const session = data.session;
  if (!session) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    accessToken: session.access_token,
  };
}

export const getSessionUser = cache(readSessionUser);

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}
