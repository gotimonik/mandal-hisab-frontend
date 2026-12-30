"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";

/** Everyone is here and no meeting was called: open one for today (nobody is notified). */
export function StartMeeting({ orgId }: { orgId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await apiMutate<{ meetingId: string }>({ path: `/orgs/${orgId}/meetings/start` });
          if (!r.ok) return void toast.error(r.error);
          router.push(`/org/${orgId}/meetings/${r.data.meetingId}`);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Play />} {t("mmode.start")}
    </Button>
  );
}
