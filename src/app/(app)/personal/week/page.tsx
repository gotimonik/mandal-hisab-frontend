import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { WeekPage } from "@/features/personal/week";

export const metadata = { title: "Personal Hisab · Your week" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalWeekPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WeekPage />
    </Suspense>
  );
}
