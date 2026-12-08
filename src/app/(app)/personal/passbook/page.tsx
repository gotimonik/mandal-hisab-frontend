import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { PersonalPassbook } from "@/features/personal/passbook";

export const metadata = { title: "Personal Hisab · Passbook" };

/** The passbook, drawn on the device from its own copy of the book (works offline). */
export default function PassbookPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PersonalPassbook />
    </Suspense>
  );
}
