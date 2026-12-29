import type { ReactNode } from "react";
import { ScreenTitle } from "@/components/app/screen-title";
import { cn } from "@/lib/utils";

/**
 * A page's title, a line about it and its buttons. Under a phone top bar (`data-appbar` on the
 * layout) the bar shows the title, so the page starts with the work itself:
 * - a description that only explains the screen moves behind the bar's ⓘ;
 * - one with facts in it (`showOnPhone`, or anything that isn't plain text) stays;
 * - the buttons stay on one line, swiped sideways when there are many.
 */
export function PageHeader({ title, description, actions, eyebrow, showOnPhone = false }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; showOnPhone?: boolean }) {
  const isHelp = typeof description === "string" && !showOnPhone;
  const stays = (!!description && !isHelp) || !!actions || !!eyebrow;
  return (
    <div className={cn("mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between max-lg:in-data-[appbar]:mb-3 max-lg:in-data-[appbar]:gap-2", !stays && "max-lg:in-data-[appbar]:sr-only print:not-sr-only")}>
      <ScreenTitle title={title} help={isHelp ? (description as string) : undefined} />
      {/* `contents`: with the title gone and nothing else to show, this takes no room of its own */}
      <div className="min-w-0 max-lg:in-data-[appbar]:contents print:block">
        {eyebrow && <div className="mb-0.5 text-xs font-semibold tracking-wide text-primary uppercase">{eyebrow}</div>}
        <h1 className="truncate text-2xl font-bold tracking-tight sm:text-[1.7rem] max-lg:in-data-[appbar]:sr-only print:not-sr-only">{title}</h1>
        {description && <div className={cn("mt-1 text-sm text-muted-foreground max-lg:in-data-[appbar]:mt-0", isHelp && "max-lg:in-data-[appbar]:hidden")}>{description}</div>}
      </div>
      {actions && (
        <div className="no-print flex flex-wrap items-center gap-2 max-lg:in-data-[appbar]:scrollbar-none max-lg:in-data-[appbar]:-mx-4 max-lg:in-data-[appbar]:-my-1 max-lg:in-data-[appbar]:flex-nowrap max-lg:in-data-[appbar]:overflow-x-auto max-lg:in-data-[appbar]:px-4 max-lg:in-data-[appbar]:py-1">{actions}</div>
      )}
    </div>
  );
}
