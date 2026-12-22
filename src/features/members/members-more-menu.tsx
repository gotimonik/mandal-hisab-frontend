"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpDown, Copy, Ellipsis, Languages, Phone, Upload, CalendarClock, FileSpreadsheet, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ImportMembersDialog } from "@/features/members/import-dialog";
import { useT } from "@/i18n/client";

/** The Members page's sheets, and (managers) its less used actions: reorder, edit names, import CSV. */
export function MembersMoreMenu({ orgId, manage }: { orgId: string; manage: boolean }) {
  const t = useT();
  const [importing, setImporting] = useState(false);
  const item = "min-h-10 gap-2.5 px-2.5 md:min-h-9";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          <Ellipsis /> {t("members.more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/collect`} />}>
            <CalendarClock /> {t("collectSheet.button")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/sheet`} />}>
            <FileSpreadsheet /> {t("sheet.button")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/insights`} />}>
            <Lightbulb /> {t("insights.button")}
          </DropdownMenuItem>
          {manage && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/order`} />}>
                <ArrowUpDown /> {t("members.reorder")}
              </DropdownMenuItem>
              <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/contacts`} />}>
                <Phone /> {t("contacts.button")}
              </DropdownMenuItem>
              <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/names`} />}>
                <Languages /> {t("members.editNames")}
              </DropdownMenuItem>
              <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/copy`} />}>
                <Copy /> {t("across.copy.button")}
              </DropdownMenuItem>
              <DropdownMenuItem className={item} onClick={() => setImporting(true)}>
                <Upload /> {t("members.importCsv")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {manage && <ImportMembersDialog orgId={orgId} open={importing} onOpenChange={setImporting} />}
    </>
  );
}
