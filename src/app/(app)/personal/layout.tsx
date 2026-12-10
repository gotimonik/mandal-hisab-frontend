import { Suspense } from "react";
import { getMe } from "@/lib/server/data";
import { isGuestVisit } from "@/lib/server/guest";
import { PersonalShell } from "@/features/personal/personal-nav";
import { BookSwitcher } from "@/features/personal/books";
import { LocalBottomBar, PersonalOffline } from "@/features/personal/offline/personal-offline";

/** The phone bottom bar: the "＋ add" uses this device's copy of the book; the account menu needs who's signed in. */
async function BottomBarWithUser() {
  if (await isGuestVisit()) return <LocalBottomBar />;
  const me = await getMe();
  return <LocalBottomBar user={{ name: me.user.name, email: me.user.email, isPlatformAdmin: me.user.isPlatformAdmin }} />;
}

/** Signed in: synced with the account. Without an account: this device only. */
async function OfflineForVisitor() {
  return <PersonalOffline guest={await isGuestVisit()} />;
}

/** Every Personal Hisab page shares its tabs (desktop) / bottom bar (phones). The page itself streams in on its own. */
export default function PersonalLayout({ children }: LayoutProps<"/personal">) {
  return (
    <PersonalShell
      // which book this device is on, and the others to switch to (this device's copy: works offline)
      switcher={
        <Suspense fallback={<div className="mb-3 h-10" />}>
          <BookSwitcher />
        </Suspense>
      }
      bottomBar={
        <Suspense fallback={null}>
          <BottomBarWithUser />
        </Suspense>
      }
    >
      {/* works offline: keeps this device's copy of the book in step with the server */}
      <Suspense fallback={null}>
        <OfflineForVisitor />
      </Suspense>
      {children}
    </PersonalShell>
  );
}
