import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { UdharPage } from "@/features/personal/udhar";

export const metadata = { title: "Personal Hisab · Udhar" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalUdharPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UdharPage />
    </Suspense>
  );
}
