import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { ReportPage } from "@/features/personal/pages/lists";

export const metadata = { title: "Personal Hisab · Reports" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalReportPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportPage />
    </Suspense>
  );
}
