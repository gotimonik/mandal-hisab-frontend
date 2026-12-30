"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const FADE = "3.5rem";

/**
 * A row that scrolls sideways and says so: while there is more on a side, that edge fades out
 * and shows a round arrow — tap it to move along, or just swipe. Nothing shows when it all fits.
 * The chosen item (`current` names it, and it carries aria-selected / aria-current) is kept in sight.
 */
export function ScrollRow({ current, className, rowClassName, children, ...nav }: ComponentProps<"nav"> & { current?: string; rowClassName?: string }) {
  const row = useRef<HTMLElement>(null);
  const settled = useRef(false);
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    el.addEventListener("scroll", measure, { passive: true });
    // also measures once at the start; the items are watched because a font or language changes their width
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    watch?.observe(el);
    for (const item of el.children) watch?.observe(item);
    return () => {
      el.removeEventListener("scroll", measure);
      watch?.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current]');
    if (el && on) el.scrollTo?.({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: settled.current ? glide() : "auto" });
    settled.current = true;
  }, [current]);

  const move = (way: 1 | -1) => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.7, behavior: glide() });
  const mask = more.left || more.right ? `linear-gradient(to right, transparent, black ${more.left ? FADE : "0px"}, black calc(100% - ${more.right ? FADE : "0px"}), transparent)` : undefined;

  return (
    <div className={cn("relative", className)}>
      <nav {...nav} ref={row} style={{ maskImage: mask, WebkitMaskImage: mask }} className={cn("scrollbar-none relative flex scroll-px-14 overflow-x-auto overscroll-x-contain", rowClassName)}>
        {children}
      </nav>
      <Arrow side="left" shown={more.left} onClick={() => move(-1)} />
      <Arrow side="right" shown={more.right} onClick={() => move(1)} />
    </div>
  );
}

const glide = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/** For fingers and mice only: keyboards and screen readers already reach every item in the row. */
function Arrow({ side, shown, onClick }: { side: "left" | "right"; shown: boolean; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-hidden
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-card text-primary shadow-md ring-1 ring-foreground/10 transition-opacity active:bg-muted",
        side === "left" ? "left-1.5 sm:left-0" : "right-1.5 sm:right-0",
        !shown && "pointer-events-none opacity-0",
      )}
    >
      <Icon className="size-5" strokeWidth={2.4} />
    </button>
  );
}
