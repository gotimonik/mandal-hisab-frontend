"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Power, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormError } from "@/components/app/field";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { apiMutate } from "@/app/actions/api";
import { site } from "@/config/site";
import { useLang, useT } from "@/i18n/client";

/**
 * The member's private, read-only hisab link: send it on WhatsApp, copy it, make a new one
 * (the old one stops working) or turn it off. The link opens in the language the admin uses.
 */
export function MemberLinkDialog({ orgId, memberId, memberName, phone, mandalName, open, onOpenChange }: { orgId: string; memberId: string; memberName: string; phone?: string | null; mandalName: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = (fresh = false) =>
    start(async () => {
      setError(null);
      const r = await apiMutate<{ path: string }>({ path: `/orgs/${orgId}/members/${memberId}/link${fresh ? "?fresh=1" : ""}` });
      if (!r.ok) return setError(r.error);
      setUrl(`${site.url}${r.data.path}?l=${lang}`);
    });

  useEffect(() => {
    if (open && !url) load();
    // only when it is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const turnOff = () =>
    start(async () => {
      const r = await apiMutate({ path: `/orgs/${orgId}/members/${memberId}/link`, method: "DELETE" });
      if (!r.ok) return setError(r.error);
      toast.success(t("mlink.offDone"));
      setUrl(null);
      onOpenChange(false);
    });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("mlink.title")}</DialogTitle>
            <DialogDescription>{t("mlink.desc", { name: memberName })}</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          {!url ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {t("mlink.loading")}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="rounded-xl bg-muted px-3 py-2 font-mono text-xs break-all select-all">{url}</p>
              <WhatsAppButton phone={phone} size="default" variant="default" className="text-white dark:text-white" label={t("mlink.send")} text={t("mlink.message", { name: memberName, mandal: mandalName, url })} />
              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      toast.success(t("mlink.copied"));
                    } catch {
                      /* clipboard blocked: the link is shown above to select */
                    }
                  }}
                >
                  <Copy /> {t("mlink.copy")}
                </Button>
                <Button variant="outline" size="sm" disabled={pending} onClick={() => window.confirm(t("mlink.renewQ")) && load(true)}>
                  {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t("mlink.renew")}
                </Button>
                <Button variant="ghost" size="sm" className="text-destructive" disabled={pending} onClick={() => window.confirm(t("mlink.offQ")) && turnOff()}>
                  <Power /> {t("mlink.off")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
