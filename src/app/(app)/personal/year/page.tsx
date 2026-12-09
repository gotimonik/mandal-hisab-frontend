import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { YearPage } from "@/features/personal/year";

export const metadata = { title: "Personal Hisab · Year summary" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function X() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <YearPage />
    </Suspense>
  );
}
