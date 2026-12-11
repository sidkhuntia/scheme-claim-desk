"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signInSchema, signUpSchema } from "@/lib/auth/forms";
import {
  signInOnServer,
  signOutOnServer,
  signUpOnServer,
  type AuthResult,
} from "@/lib/auth/server";

const HOME = "/dashboard";

function fail(page: string, error: string, retryAfter?: number): never {
  const query = new URLSearchParams({ error });
  if (retryAfter) query.set("retry", String(retryAfter));
  redirect(`${page}?${query}`);
}

async function finish(page: string, result: AuthResult): Promise<never> {
  if (!result.ok) fail(page, result.error, result.retryAfter);
  const { name, value, options } = result.cookie;
  (await cookies()).set(name, value, options);
  redirect(HOME);
}

export async function signIn(formData: FormData) {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) fail("/sign-in", "invalid_input");
  await finish("/sign-in", await signInOnServer(parsed.data.email, parsed.data.password));
}

export async function signUp(formData: FormData) {
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    name: formData.get("name") || undefined,
  });
  if (!parsed.success) fail("/sign-up", "invalid_input");
  const { email, password, name } = parsed.data;
  await finish("/sign-up", await signUpOnServer(email, password, name ?? email.split("@")[0]));
}

export async function signOut() {
  const jar = await cookies();
  const sessionCookies = jar.getAll().filter((c) => c.name.endsWith("amplifygen3.session_token"));
  await signOutOnServer(sessionCookies);
  for (const { name } of sessionCookies) {
    jar.set(name, "", { path: "/", maxAge: 0, httpOnly: true, secure: name.startsWith("__") });
  }
  redirect("/");
}
