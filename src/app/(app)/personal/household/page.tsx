import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { HouseholdPage } from "@/features/personal/household";

export const metadata = { title: "Personal Hisab · Household" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalHouseholdPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HouseholdPage />
    </Suspense>
  );
}
