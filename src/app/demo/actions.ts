"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { signUpOnServer } from "@/lib/auth/server";
import { getSessionUser, readSessionUser } from "@/lib/auth/session";
import { getTenant, requireTenant } from "@/lib/tenancy";
import { isDemoEmail, newDemoCredentials } from "@/demo/account";
import { purgeStaleDemos, resetDemo } from "@/demo/start";

// One click opens a sample distributor that belongs to this browser alone. Coming back in the same
// browser returns to the same sample; another browser gets its own, so nobody sees or resets
// anyone else's changes.
export async function tryDemo() {
  const current = await getSessionUser();
  if (current && isDemoEmail(current.email)) {
    if (await getTenant()) redirect("/dashboard");
    // Its sample expired or never finished: build it again for the same visitor.
    try {
      await resetDemo(current);
    } catch {
      redirect("/?demo=seed");
    }
    redirect("/dashboard");
  }

  const { email, password } = newDemoCredentials();
  const result = await signUpOnServer(email, password, "Demo visitor");
  if (!result.ok) redirect(`/?demo=${result.error}`);
  const { name, value, options } = result.cookie;
  (await cookies()).set(name, value, options);

  const user = await readSessionUser();
  if (!user) redirect("/?demo=unknown");
  try {
    await resetDemo(user);
  } catch {
    redirect("/?demo=seed");
  }
  after(() => purgeStaleDemos().catch(() => undefined));
  redirect("/dashboard");
}

// Resets the signed-in visitor's own sample. A distributor that is not a demo is never reset.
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
