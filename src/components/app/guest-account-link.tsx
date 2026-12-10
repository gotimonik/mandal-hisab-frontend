"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";

/** Top bar, Personal Hisab without an account: keep the hisab safe in an account (it moves across). */
export function GuestAccountLink() {
  const t = useT();
  return (
    <Link href={`/register?next=${encodeURIComponent("/personal")}`} className="inline-flex h-9 items-center rounded-xl bg-primary px-3 text-[13px] font-semibold whitespace-nowrap text-primary-foreground hover:bg-primary/90">
      {t("phGuest.create")}
    </Link>
  );
}
