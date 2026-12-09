import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { OccasionsPage } from "@/features/personal/occasions";

export const metadata = { title: "Personal Hisab · Occasions" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalOccasionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OccasionsPage />
    </Suspense>
  );
}
