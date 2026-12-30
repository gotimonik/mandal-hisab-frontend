import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { SharedPage } from "@/features/personal/shared";

export const metadata = { title: "Payment screenshot" };

/** A payment screenshot shared from Google Pay, PhonePe … (or picked here): read on the phone, then noted. */
export default function PersonalSharedPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SharedPage />
    </Suspense>
  );
}
