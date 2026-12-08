import { Suspense } from "react";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { WalletPage } from "@/features/personal/pages/manage";

export const metadata = { title: "Personal Hisab · Wallet" };

/** Drawn on the device from its own copy of the book (features/personal/offline), so it works offline. */
export default function PersonalWalletPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WalletPage />
    </Suspense>
  );
}
