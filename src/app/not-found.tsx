import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6">
      <h1 className="heading">That page does not exist</h1>
      <p className="mt-3">
        Go to the <Link href="/dashboard" className="text-stamp">dashboard</Link>.
      </p>
    </main>
  );
}
