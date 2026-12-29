"use client";

import { Fragment, Suspense, useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { startNavigationProgress } from "@/components/app/navigation-progress";
import { cn } from "@/lib/utils";

/**
 * Turn a filter/search form into a URL and go there inside the app — no full page reload.
 * Empty fields are dropped and the page number resets, so filters stay shareable in the URL.
 */
export function useQueryForm(local = false) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const go = (href: string) => {
    // a page drawn on the device (Personal Hisab): only the address changes, so it works offline
    if (local) return window.history.pushState(null, "", href);
    startNavigationProgress();
    start(() => router.push(href, { scroll: false }));
  };
  /** the address for what the form holds now */
  const hrefOf = (form: HTMLFormElement) => {
    const q = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim() !== "" && k !== "page") q.set(k, v.trim());
    const s = q.toString();
    return s ? `${pathname}?${s}` : pathname;
  };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    go(hrefOf(e.currentTarget));
  };
  /** search as it is typed: the address is replaced, so Back doesn't step through every letter */
  const live = (form: HTMLFormElement) => start(() => router.replace(hrefOf(form), { scroll: false }));
  return { onSubmit, go, live, pending };
}

/** Re-mount the (uncontrolled) fields whenever the URL changes, so they always show the filters in effect. */
function KeyedByUrl({ children }: { children: ReactNode }) {
  const sp = useSearchParams();
  return <Fragment key={sp.toString()}>{children}</Fragment>;
}

type Chip = { name: string; label: string; value: string };

/** What the filters in effect say, read from the form's own fields (so every page's filters work as they are). */
function readChips(form: HTMLFormElement, sp: URLSearchParams): Chip[] {
  const chips: Chip[] = [];
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) continue;
    if (!el.name || el.type === "hidden" || el.type === "submit") continue;
    const v = sp.get(el.name);
    if (!v) continue;
    const label = el.closest("label")?.firstChild?.textContent?.trim() || el.getAttribute("aria-label") || el.name;
    let value = v;
    if (el instanceof HTMLSelectElement) value = Array.from(el.options).find((o) => o.value === v)?.text ?? v;
    else if (el.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(v)) value = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${v}T00:00:00Z`));
    chips.push({ name: el.name, label, value });
  }
  return chips;
}

/**
 * Filters live in the URL so they survive refresh and can be shared; applying them never reloads
 * the page. On screen they take one line: a "Filters" button (with how many are on) and a chip
 * for each filter in effect, removable in a tap. The fields themselves open in a panel — a sheet
 * from the bottom on phones, a drop-down panel on a computer.
 */
export function FilterBar({ children, resetHref, local = false }: { children: ReactNode; resetHref: string; /** the page is drawn on the device: filter without asking the server */ local?: boolean }) {
  const t = useT();
  const { onSubmit, go, pending } = useQueryForm(local);
  const sp = useSearchParams();
  const pathname = usePathname();
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [chips, setChips] = useState<Chip[]>([]);
  const spKey = sp.toString();

  // the chips follow the URL (fields re-mount on every change, see KeyedByUrl)
  useEffect(() => {
    const id = requestAnimationFrame(() => form.current && setChips(readChips(form.current, new URLSearchParams(spKey))));
    return () => cancelAnimationFrame(id);
  }, [spKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const without = (name: string) => {
    const q = new URLSearchParams(spKey);
    q.delete(name);
    q.delete("page");
    const s = q.toString();
    go(s ? `${pathname}?${s}` : pathname);
  };

  return (
    <div className="no-print relative mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant={chips.length ? "default" : "outline"} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="filter-panel" className="h-10 gap-2 rounded-full px-4">
          {pending ? <Loader2 className="animate-spin" /> : <SlidersHorizontal />}
          {t("common.filters")}
          {chips.length > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-white text-xs font-bold text-primary">{chips.length}</span>}
        </Button>
        {chips.map((c) => (
          <span key={c.name} className="flex h-9 max-w-full items-center gap-1 rounded-full bg-card pr-1 pl-3 text-sm ring-1 ring-border">
            <span className="truncate">
              <span className="text-muted-foreground">{c.label}:</span> <b className="font-semibold">{c.value}</b>
            </span>
            <button type="button" onClick={() => without(c.name)} aria-label={t("common.removeFilter", { name: c.label })} className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-4" />
            </button>
          </span>
        ))}
        {chips.length > 1 && (
          <button type="button" onClick={() => go(resetHref)} className="h-9 rounded-full px-3 text-sm font-semibold text-primary hover:bg-primary/5">
            {t("common.clearAll")}
          </button>
        )}
      </div>

      {/* tap outside to close */}
      {open && <button type="button" aria-label={t("common.close")} tabIndex={-1} className="fixed inset-0 z-40 cursor-default bg-black/30 sm:bg-transparent" onClick={() => setOpen(false)} />}

      {/* kept mounted while closed, so the chips can read what each filter is called */}
      <form
        id="filter-panel"
        ref={form}
        hidden={!open}
        onSubmit={(e) => {
          onSubmit(e);
          setOpen(false);
        }}
        aria-busy={pending || undefined}
        aria-label={t("common.filters")}
        className={cn(
          "z-50 flex flex-col gap-4 bg-card p-4 shadow-xl ring-1 ring-border",
          !open && "hidden",
          // phones: a sheet from the bottom; computer: a panel under the button
          "fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl pb-[max(1rem,env(safe-area-inset-bottom))]",
          "sm:absolute sm:inset-x-auto sm:top-12 sm:bottom-auto sm:left-0 sm:max-h-none sm:w-[min(44rem,calc(100vw-2rem))] sm:rounded-2xl sm:pb-4",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-base font-bold">{t("common.filters")}</p>
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-full bg-muted/70" aria-label={t("common.close")} onClick={() => setOpen(false)}>
            <X />
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3">
          <Suspense fallback={children}>
            <KeyedByUrl>{children}</KeyedByUrl>
          </Suspense>
        </div>
        <div className="flex gap-2 border-t border-border pt-3">
          <Button type="submit" className="h-11 flex-1 sm:flex-none sm:px-8" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {pending ? t("common.applying") : t("common.apply")}
          </Button>
          <Button
            type="reset"
            variant="ghost"
            className="h-11"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              go(resetHref);
            }}
          >
            {t("common.reset")}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** A search box that searches inside the app as you type (no reload, no button to press on phones). `hidden` keeps other filters (e.g. the status tab). */
export function SearchBox({ defaultValue, placeholder, label, buttonLabel, hidden = {}, className }: { defaultValue?: string; placeholder?: string; label: string; buttonLabel: string; hidden?: Record<string, string | undefined>; className?: string }) {
  const { onSubmit, live, pending } = useQueryForm();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // the address changed some other way (a filter, Back): show its search, but never over what is being typed
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = defaultValue ?? "";
  }, [defaultValue]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <form role="search" onSubmit={onSubmit} aria-busy={pending || undefined} className={cn("no-print flex gap-2", className)}>
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <div className="relative flex-1 sm:max-w-sm">
        {pending ? (
          <Loader2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : (
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        )}
        <Input
          ref={input}
          name="q"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          onChange={(e) => {
            const form = e.currentTarget.form;
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => form && live(form), 350);
          }}
          defaultValue={defaultValue} placeholder={placeholder} aria-label={label} className="pl-9" />
      </div>
      <Button type="submit" variant="secondary" disabled={pending} className="hidden sm:inline-flex">
        {buttonLabel}
      </Button>
    </form>
  );
}

export function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm font-medium text-muted-foreground", className)}>
      {label}
      {children}
    </label>
  );
}
