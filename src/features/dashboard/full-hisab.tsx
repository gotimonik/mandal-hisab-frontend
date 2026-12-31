"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

const KEY = "mh:home:full";

/**
 * The rest of the Mandal's figures. On phones they wait behind one button, so home stays about
 * one screen long (the phone remembers if the person keeps it open); on a computer they always show.
 */
export function FullHisab({ children }: { children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem(KEY) === "1") setOpen(true);
    } catch {
      /* private mode: starts closed */
    }
  }, []);
  const toggle = () => {
    setOpen(!open);
    try {
      if (open) window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, "1");
    } catch {
      /* not remembered */
    }
  };
  return (
    <>
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls="full-hisab" className="no-print mt-4 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-card text-[0.9375rem] font-semibold text-primary shadow-card ring-1 ring-foreground/[0.06] active:bg-muted lg:hidden">
        {open ? t("go.lessHisab") : t("go.fullHisab")}
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      <div id="full-hisab" className={cn(!open && "max-lg:hidden print:block")}>
        {children}
      </div>
    </>
  );
}
