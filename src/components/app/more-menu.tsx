"use client";

import { createContext, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n/client";

/**
 * The page header's "More" menu. A page shows its one or two main buttons; everything used now and
 * then goes here, with anything that deletes or ends something last, in red.
 *
 * An item is a link (href), or one of the page's usual buttons (`action`: a dialog, ActionButton,
 * EraseButton, CSV download …): inside the menu it shows no button of its own and is opened, or
 * run, by the menu item.
 */
export interface MoreItem {
  key: string;
  label: string;
  icon?: ReactNode;
  href?: string;
  action?: ReactNode;
  destructive?: boolean;
}

interface FromMenu {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
const Ctx = createContext<FromMenu | null>(null);
/** For buttons that can live in the menu: null when shown on their own. */
export const useFromMenu = () => useContext(Ctx);
/** What such a button renders inside (a dialog's content): buttons in there are ordinary again. */
export function OutOfMenu({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={null}>{children}</Ctx.Provider>;
}
/** For a button that acts straight away (no dialog): run it when its menu item is picked. */
export function useRunFromMenu(run: () => void, enabled = true) {
  const menu = useFromMenu();
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (!enabled || !menu?.open) return;
    menu.onOpenChange(false);
    latest.current();
    // only when it is picked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu?.open]);
  return menu;
}

export function MoreMenu({ items: all, size = "default" }: { items: (MoreItem | false | null | undefined)[]; size?: "default" | "sm" }) {
  const t = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const given = all.filter((x): x is MoreItem => !!x);
  const items = [...given.filter((x) => !x.destructive), ...given.filter((x) => x.destructive)];
  if (!items.length) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="outline" size={size} />}>
          <Ellipsis /> {t("members.more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {items.map((x, i) => (
            <Fragment key={x.key}>
              {x.destructive && i > 0 && !items[i - 1].destructive && <DropdownMenuSeparator />}
              <DropdownMenuItem className="min-h-10 gap-2.5 px-2.5 md:min-h-9" variant={x.destructive ? "destructive" : "default"} {...(x.href ? { render: <Link href={x.href} /> } : { onClick: () => setPicked(x.key) })}>
                {x.icon} {x.label}
              </DropdownMenuItem>
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {items.map((x) =>
        x.action ? (
          <Ctx.Provider key={x.key} value={{ open: picked === x.key, onOpenChange: (o) => setPicked((p) => (o ? x.key : p === x.key ? null : p)) }}>
            {x.action}
          </Ctx.Provider>
        ) : null,
      )}
    </>
  );
}
