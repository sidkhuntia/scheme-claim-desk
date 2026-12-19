"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isDemoEmail } from "@/demo/account";
import { requireUser } from "@/lib/auth/session";
import { createTenant, getTenant } from "@/lib/tenancy";

const nameSchema = z.string().trim().min(2).max(80);

export async function setUpDistributor(formData: FormData) {
  const user = await requireUser();
  if (await getTenant()) redirect("/dashboard");
  if (isDemoEmail(user.email)) redirect("/?demo=expired");
  const name = nameSchema.safeParse(formData.get("name"));
  if (!name.success) redirect("/setup?error=invalid_input");
  const made = await createTenant(user, name.data);
  redirect(made.ok ? "/dashboard" : "/setup?error=failed");
}
