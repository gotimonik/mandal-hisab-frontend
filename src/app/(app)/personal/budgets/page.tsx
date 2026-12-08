import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { BudgetsPage } from "@/features/personal/pages/manage";

export const metadata = { title: "Personal Hisab · Budgets" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalBudgetsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BudgetsPage />
    </Suspense>
  );
}
