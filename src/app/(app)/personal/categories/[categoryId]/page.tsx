import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { CategoryPage } from "@/features/personal/pages/manage";

export const metadata = { title: "Personal Hisab · Category" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalCategoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CategoryPage />
    </Suspense>
  );
}
