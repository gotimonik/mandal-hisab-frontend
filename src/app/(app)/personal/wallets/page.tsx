import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { WalletsPage } from "@/features/personal/pages/manage";

export const metadata = { title: "Personal Hisab · Wallets" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalWalletsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WalletsPage />
    </Suspense>
  );
}
