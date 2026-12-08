import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { EntriesPage } from "@/features/personal/pages/lists";

export const metadata = { title: "Personal Hisab · Entries" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalEntriesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EntriesPage />
    </Suspense>
  );
}
