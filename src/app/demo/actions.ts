"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signInOnServer, signUpOnServer } from "@/lib/auth/server";
import { getSessionUser } from "@/lib/auth/session";
import { getTenant, requireTenant } from "@/lib/tenancy";
import { resetDemo } from "@/demo/start";

const EMAIL = "demo@scheme-claim-desk.example";
// The demo account only ever sees the demo distributor, so its password is not a secret.
const PASSWORD = process.env.DEMO_PASSWORD?.trim() || "claim-desk-demo-2026";

export async function tryDemo() {
  let result = await signInOnServer(EMAIL, PASSWORD);
  if (!result.ok && result.error !== "unreachable") result = await signUpOnServer(EMAIL, PASSWORD, "Demo");
  if (!result.ok) redirect(`/?demo=${result.error}`);
  const { name, value, options } = result.cookie;
  (await cookies()).set(name, value, options);

  const user = await getSessionUser();
  if (!user) redirect("/?demo=unknown");
  if (!(await getTenant())) {
    try {
      await resetDemo(user);
    } catch {
      redirect("/?demo=seed");
    }
  }
  redirect("/dashboard");
}

export async function resetDemoAction() {
  const { user, tenant } = await requireTenant();
  if (!tenant.isDemo) redirect("/dashboard");
  try {
    await resetDemo(user);
  } catch {
    redirect("/dashboard?reset=failed");
  }
  redirect("/dashboard?reset=done");
}
