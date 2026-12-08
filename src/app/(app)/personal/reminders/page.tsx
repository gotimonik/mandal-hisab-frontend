import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { RemindersPage } from "@/features/personal/pages/lists";

export const metadata = { title: "Personal Hisab · Reminders" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalRemindersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RemindersPage />
    </Suspense>
  );
}
