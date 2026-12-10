"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { GUEST, usePersonalStore } from "@/features/personal/offline/store";

/** Top bar, Personal Hisab without an account: keep the hisab safe in an account (it moves across). */
export function GuestAccountLink() {
  const t = useT();
  // a screen kept for use without an account, opened offline by someone signed in: not for them
  const user = usePersonalStore().user;
  if (user && user !== GUEST) return null;
  return (
    <Link href={`/register?next=${encodeURIComponent("/personal")}`} className="inline-flex h-9 items-center rounded-xl bg-primary px-3 text-[13px] font-semibold whitespace-nowrap text-primary-foreground hover:bg-primary/90">
      {t("phGuest.create")}
    </Link>
  );
}
