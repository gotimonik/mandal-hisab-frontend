"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pin } from "lucide-react";
import { toast } from "sonner";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Keeps a Mandal at the top of the person's own list (saved on their account), or lets it go. */
export function PinButton({ orgId, name, pinned, className }: { orgId: string; name: string; pinned: boolean; className?: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={pinned}
      aria-label={t(pinned ? "onb.unpin" : "onb.pin", { name })}
      title={t(pinned ? "onb.unpin" : "onb.pin", { name })}
      onClick={() =>
        start(async () => {
          const r = await apiMutate({ path: `/me/mandals/${orgId}/pin`, body: { pinned: !pinned } });
          if (!r.ok) return void toast.error(r.error);
          toast.success(t(pinned ? "onb.unpinDone" : "onb.pinDone", { name }));
          router.refresh();
        })
      }
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-full transition-colors [&_svg]:size-[1.125rem]", className)}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Pin className={cn(pinned && "fill-current")} />}
    </button>
  );
}
