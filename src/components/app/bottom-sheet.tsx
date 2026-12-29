"use client";

import { useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Pulled down this far (px), the sheet closes. */
const CLOSE_AT = 90;

/** The app's sheet from the bottom: a handle and title that can be pulled down to close it. */
export function BottomSheet({ open, onOpenChange, title, children, className }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode; className?: string }) {
  const t = useT();
  const top = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const popup = () => top.current?.closest<HTMLElement>('[data-slot="sheet-content"]');
  const move = (y: number) => {
    const el = popup();
    if (!el || start.current === null) return;
    el.style.transition = "none";
    el.style.transform = `translateY(${Math.max(0, y - start.current)}px)`;
  };
  const end = (y: number | null) => {
    const el = popup();
    const from = start.current;
    start.current = null;
    if (!el || from === null) return;
    el.style.transition = "";
    if (y !== null && y - from > CLOSE_AT) return onOpenChange(false);
    el.style.transform = "";
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" showCloseButton={false} className={cn("max-h-[90dvh] rounded-t-3xl border-0 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]", className)}>
        <div
          ref={top}
          className="-mt-3 flex shrink-0 touch-none flex-col gap-3 pt-3"
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" || (e.target as Element).closest("button")) return;
            start.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => move(e.clientY)}
          onPointerUp={(e) => end(e.clientY)}
          onPointerCancel={() => end(null)}
        >
          <span aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-foreground/15" />
          <SheetHeader className="flex-row items-center justify-between p-0">
            <SheetTitle className="text-lg font-semibold">{title}</SheetTitle>
            <Button variant="ghost" size="icon-sm" className="rounded-full bg-muted/70" aria-label={t("common.close")} onClick={() => onOpenChange(false)}>
              <X />
            </Button>
          </SheetHeader>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}
