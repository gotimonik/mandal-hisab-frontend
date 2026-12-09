import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { GoalsPage } from "@/features/personal/goals";

export const metadata = { title: "Personal Hisab · Savings goals" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalGoalsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GoalsPage />
    </Suspense>
  );
}
