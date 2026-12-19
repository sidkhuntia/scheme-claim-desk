import { PageSkeleton } from "@/components/desk/Skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <PageSkeleton />
    </main>
  );
}
