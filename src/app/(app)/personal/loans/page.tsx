import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { LoansPage } from "@/features/personal/loans";

export const metadata = { title: "Personal Hisab · Loans" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalLoansPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LoansPage />
    </Suspense>
  );
}
