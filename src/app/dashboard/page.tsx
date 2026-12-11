import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  await requireUser();
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 xl:px-0">
      <h1 className="heading">Dashboard</h1>
      <p className="mt-2">No schemes yet.</p>
    </main>
  );
}
