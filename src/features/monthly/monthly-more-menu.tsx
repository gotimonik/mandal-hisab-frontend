"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarClock, Ellipsis, ListChecks, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChangeDueDayDialog, ChangeHaptaDialog } from "@/features/monthly/hapta-setup";
import { useT } from "@/i18n/client";

/**
 * The Monthly page's less used actions, kept out of the header: month summary, month close, and
 * (admins) changing the hapta amount or due date.
 */
export function MonthlyMoreMenu({
  summaryHref,
  closeHref,
  hapta,
}: {
  /** null: not allowed to see it */
  summaryHref: string | null;
  closeHref: string | null;
  /** admins only: what the change dialogs need */
  hapta: { currentRupees: string; nextMonth: string; dueDay: number; thisMonth: string; startMonth: string } | null;
}) {
  const t = useT();
  const [dialog, setDialog] = useState<"amount" | "due" | null>(null);
  if (!summaryHref && !closeHref && !hapta) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
          <Ellipsis /> {t("members.more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {summaryHref && (
            <DropdownMenuItem render={<Link href={summaryHref} />}>
              <BarChart3 /> {t("monthly.summary")}
            </DropdownMenuItem>
          )}
          {closeHref && (
            <DropdownMenuItem render={<Link href={closeHref} />}>
              <ListChecks /> {t("routine.title")}
            </DropdownMenuItem>
          )}
          {hapta && (summaryHref || closeHref) && <DropdownMenuSeparator />}
          {hapta && (
            <>
              <DropdownMenuItem onClick={() => setDialog("amount")}>
                <Pencil /> {t("hs.change")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setDialog("due")}>
                <CalendarClock /> {t("hs.dueChange")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {hapta && (
        <>
          <ChangeHaptaDialog currentRupees={hapta.currentRupees} nextMonth={hapta.nextMonth} open={dialog === "amount"} onOpenChange={(o) => setDialog(o ? "amount" : null)} />
          <ChangeDueDayDialog dueDay={hapta.dueDay} thisMonth={hapta.thisMonth} startMonth={hapta.startMonth} open={dialog === "due"} onOpenChange={(o) => setDialog(o ? "due" : null)} />
        </>
      )}
    </>
  );
}
