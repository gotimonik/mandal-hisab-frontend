import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { CategoriesPage } from "@/features/personal/pages/manage";

export const metadata = { title: "Personal Hisab · Categories" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalCategoriesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CategoriesPage />
    </Suspense>
  );
}
