import { NO_INDEX } from "@/lib/seo";
import { LangBoundary } from "@/i18n/boundary";
import { SimpleHeader } from "@/features/auth/simple-header";
import { NativePush } from "@/components/app/native-push";
import { AppLock } from "@/components/app/app-lock";
import { PullToRefresh } from "@/components/app/pull-to-refresh";
import { PhoneFeel } from "@/components/app/phone-feel";
import { Suspense } from "react";
import { HeaderAccount } from "@/components/app/header-account";
import { isGuestVisit } from "@/lib/server/guest";
import { GuestAccountLink } from "@/components/app/guest-account-link";

/** The account menu — or, for Personal Hisab without an account, a "Create account" link. */
async function AccountOrGuest() {
  if (await isGuestVisit()) return <GuestAccountLink />;
  return <HeaderAccount />;
}
/** Push notifications need an account. */
async function PushIfSignedIn() {
  return (await isGuestVisit()) ? null : <NativePush />;
}

/** The signed-in app is private: keep it out of search results. */
export const metadata = { robots: NO_INDEX };

export default function SimpleLayout({ children }: LayoutProps<"/">) {
  return (
    <div data-appbar className="flex min-h-dvh flex-col">
      <LangBoundary>
        <SimpleHeader
          account={
            <Suspense fallback={<span aria-hidden className="size-8 rounded-full bg-muted" />}>
              <AccountOrGuest />
            </Suspense>
          }
        />
        <Suspense fallback={null}>
          <PushIfSignedIn />
        </Suspense>
        <AppLock />
        <PullToRefresh />
        <Suspense fallback={null}>
          <PhoneFeel slide={false} />
        </Suspense>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-6 sm:px-6 lg:py-6">{children}</main>
      </LangBoundary>
    </div>
  );
}
