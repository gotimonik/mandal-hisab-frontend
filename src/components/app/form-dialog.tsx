"use client";

import { OutOfMenu, useFromMenu } from "@/components/app/more-menu";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconChip } from "@/components/app/bits";
import type { Tone } from "@/lib/tones";

const CloseCtx = createContext<() => void>(() => {});
export const useDialogClose = () => useContext(CloseCtx);

/** Remove a one-shot query param (e.g. ?new=1 from a quick action) so a refresh doesn't reopen the dialog. */
// (state null: Next.js then follows the new address; otherwise its next refresh brings the old one back)
export function dropQueryParam(name: string) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(name)) return;
  url.searchParams.delete(name);
  window.history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
}

export function FormDialog({
  trigger,
  triggerVariant = "default",
  triggerSize = "default",
  triggerClassName,
  title,
  description,
  children,
  wide = false,
  defaultOpen = false,
  openParam = "new",
  icon,
  tone = "indigo",
  open: openProp,
  onOpenChange,
}: {
  /** null: no button of its own (opened from somewhere else, e.g. a menu, with `open`) */
  trigger: ReactNode;
  triggerVariant?: "default" | "outline" | "secondary" | "ghost" | "destructive";
  triggerSize?: "default" | "sm" | "xs" | "lg";
  triggerClassName?: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** Open straight away — used by the quick-action links (…?new=1). */
  defaultOpen?: boolean;
  /** Query param that opened it; removed from the URL when the dialog closes. */
  openParam?: string;
  /** Coloured icon shown beside the title (same colour language as the pages: lib/tones). */
  icon?: ReactNode;
  tone?: Tone;
  /** controlled from outside (with onOpenChange) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openState, setOpen] = useState(defaultOpen);
  /** in a page's More menu: opened from there, with no button of its own */
  const menu = useFromMenu();
  const open = openProp ?? menu?.open ?? openState;
  // the same link opened again (e.g. …?pay=1): Next.js shows the page it kept, with this dialog
  // closed as it was left. Effects run again then, so open it if the address still asks for it.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known on the device
    if (defaultOpen && new URLSearchParams(window.location.search).has(openParam)) setOpen(true);
  }, [defaultOpen, openParam]);
  const change = (o: boolean) => {
    setOpen(o);
    onOpenChange?.(o);
    menu?.onOpenChange(o);
    if (!o && defaultOpen) dropQueryParam(openParam);
  };
  return (
    <Dialog open={open} onOpenChange={change}>
      {trigger != null && !menu && <DialogTrigger render={<Button type="button" variant={triggerVariant} size={triggerSize} className={triggerClassName} />}>{trigger}</DialogTrigger>}
      <DialogContent className={cn(wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <DialogHeader className={cn(icon && "flex-row items-start gap-3")}>
          {icon && (
            <IconChip tone={tone} className="mt-0.5">
              {icon}
            </IconChip>
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </div>
        </DialogHeader>
        <CloseCtx.Provider value={() => change(false)}><OutOfMenu>{open && children}</OutOfMenu></CloseCtx.Provider>
      </DialogContent>
    </Dialog>
  );
}
