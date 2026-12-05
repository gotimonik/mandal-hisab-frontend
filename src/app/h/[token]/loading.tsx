import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shown while the member's hisab loads. It is also the Suspense boundary the page needs: the
 * page reads the link's token and language, so it can't be built ahead of time.
 */
export default function Loading() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 py-6" aria-busy>
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-5 w-48" />
        </div>
      </div>
      <Skeleton className="h-32 rounded-3xl" />
      <Skeleton className="h-24 rounded-3xl" />
      <Skeleton className="h-48 rounded-3xl" />
    </main>
  );
}
