import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { FamilyPage } from "@/features/personal/family";

export const metadata = { title: "Personal Hisab · Family" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalFamilyPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FamilyPage />
    </Suspense>
  );
}
