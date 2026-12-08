import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { PersonalHome } from "@/features/personal/home";

export const metadata = { title: "Personal Hisab" };

/**
 * The Personal Hisab home page. It's drawn on the device from its own copy of the book
 * (features/personal/offline), so it opens and keeps working without internet.
 */
export default function PersonalPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PersonalHome />
    </Suspense>
  );
}
