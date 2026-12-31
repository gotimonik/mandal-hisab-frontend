"use client";

import { useTransition } from "react";
import { useT } from "@/i18n/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2 } from "lucide-react";
import { apiMutate } from "@/lib/api-client";

/**
 * "Open" on a notification. An unread one is marked as read first, so the bell count
 * is already right on the page it opens. If marking fails we still open the link.
 */
export function OpenNotificationLink({ id, href, unread }: { id: string; href: string; unread: boolean }) {
  const router = useRouter();
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <Link
      href={href}
      aria-busy={pending || undefined}
      onClick={(e) => {
        // Let ctrl/cmd-click, middle-click etc. behave like a normal link.
        if (!unread || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        start(async () => {
          const res = await apiMutate({ path: "/notifications/read", body: { ids: [id] } }).catch(() => null);
          router.push(href);
          // the bell count lives in the shared layout, which a plain navigation keeps as-is
          if (res?.ok) router.refresh();
        });
      }}
      className="flex items-center gap-0.5 rounded-full bg-primary/10 px-2.5 min-h-9 py-1 text-xs font-semibold text-primary hover:bg-primary/15"
    >
      {t("upd.open")} {pending ? <Loader2 className="size-3.5 animate-spin" /> : <ChevronRight className="size-3.5" />}
    </Link>
  );
}
