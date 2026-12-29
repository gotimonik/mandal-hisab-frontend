"use client";

import { useEffect } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { isRepeat } from "@/components/app/duplicate-notice";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";
import { isHeld, isTemporary, readQueue, writeQueue, type QueuedEntry } from "./queue";

/**
 * Payments still on this phone (a one-tap Paid just before leaving Collection day, or taken without
 * internet) are sent from whichever Mandal screen is open — nobody has to go back for them.
 * Collection day sends its own. A payment sent twice is recorded once: each has its own key.
 */
export function QueueSender() {
  const { orgId } = useParams<{ orgId: string }>();
  const collecting = usePathname() === `/org/${orgId}/collect`;
  const router = useRouter();
  const t = useT();
  useEffect(() => {
    if (collecting) return;
    let busy = false;
    let timer = 0;
    const change = (fn: (q: QueuedEntry[]) => QueuedEntry[]) => writeQueue(orgId, fn(readQueue(orgId)));
    const send = async () => {
      if (busy) return;
      const queue = readQueue(orgId).filter((e) => !e.error);
      // still time to undo it: come back when that is over
      const held = queue.filter((e) => isHeld(e));
      window.clearTimeout(timer);
      if (held.length) timer = window.setTimeout(send, Math.max(0, Math.min(...held.map((e) => e.holdUntil!)) - Date.now()) + 50);
      const ready = queue.filter((e) => !isHeld(e));
      if (!ready.length || navigator.onLine === false) return;
      busy = true;
      let sent = 0;
      try {
        for (const e of ready) {
          const r = await apiMutate({ path: `/orgs/${orgId}/members/${e.memberId}/collect`, body: e.body });
          if (r.ok) {
            sent++;
            change((q) => q.filter((x) => x.key !== e.key));
          } else if (isTemporary(r.code)) break;
          else {
            // shown on Collection day too, where it can be recorded again or removed
            change((q) => q.map((x) => (x.key === e.key ? { ...x, error: r.error, repeat: isRepeat(r) } : x)));
            toast.error(`${e.name}: ${r.error}`, { duration: 10_000, action: { label: t("cday.title"), onClick: () => router.push(`/org/${orgId}/collect`) } });
          }
        }
      } catch {
        /* no network: tried again below */
      } finally {
        busy = false;
      }
      if (sent) {
        toast.success(t("cday.sent", { n: sent }));
        router.refresh();
      }
    };
    void send();
    const often = window.setInterval(send, 30_000);
    window.addEventListener("online", send);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(often);
      window.removeEventListener("online", send);
    };
  }, [orgId, collecting, router, t]);
  return null;
}
