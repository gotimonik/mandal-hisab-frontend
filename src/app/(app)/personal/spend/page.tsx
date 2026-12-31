import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { SpendPage } from "@/features/personal/spend";

export const metadata = { title: "Personal Hisab · You can spend today" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalSpendPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SpendPage />
    </Suspense>
  );
}
