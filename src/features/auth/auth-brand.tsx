"use client";

import Link from "next/link";
import { HandCoins } from "lucide-react";
import { useT } from "@/i18n/client";

/** Logo and tagline above the sign-in / sign-up card. */
export function AuthBrand() {
  const t = useT();
  return (
    <>
      {/* compact on a phone, so the form starts high on the screen */}
      <Link href="/" className="mb-4 flex flex-col items-center gap-1.5 text-center text-white sm:mb-6 sm:gap-2">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-white/15 shadow-lg ring-1 ring-white/25 backdrop-blur sm:size-14">
          <HandCoins className="size-6 sm:size-7" />
        </span>
        <span className="text-xl font-extrabold tracking-tight sm:text-2xl">MandalHisab</span>
        <span className="text-xs text-white/85 sm:text-sm">{t("auth.tagline")}</span>
      </Link>
    </>
  );
}
