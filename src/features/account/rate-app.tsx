"use client";

import { ChevronRight, Star } from "lucide-react";
import { IconChip } from "@/components/app/bits";
import { nativePlatform } from "@/lib/native-plugins";
import { reviewLink } from "@/lib/app-review";
import { useT } from "@/i18n/client";

/** Account page, app only: opens MandalHisab in the App Store / Google Play, where a review is written. */
export function RateApp() {
  const t = useT();
  const href = reviewLink(nativePlatform());
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06] active:bg-muted sm:p-5">
      <IconChip tone="amber">
        <Star />
      </IconChip>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t("native.rate")}</span>
        <span className="block text-sm text-muted-foreground">{t("native.rateSub")}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}
