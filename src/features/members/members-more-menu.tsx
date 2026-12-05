"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpDown, Copy, Ellipsis, Languages, Phone, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ImportMembersDialog } from "@/features/members/import-dialog";
import { useT } from "@/i18n/client";

/** The Members page's less used actions (managers): reorder, edit names, import CSV. */
export function MembersMoreMenu({ orgId }: { orgId: string }) {
  const t = useT();
  const [importing, setImporting] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          <Ellipsis /> {t("members.more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem render={<Link href={`/org/${orgId}/members/order`} />}>
            <ArrowUpDown /> {t("members.reorder")}
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href={`/org/${orgId}/members/contacts`} />}>
            <Phone /> {t("contacts.button")}
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href={`/org/${orgId}/members/names`} />}>
            <Languages /> {t("members.editNames")}
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href={`/org/${orgId}/members/copy`} />}>
            <Copy /> {t("across.copy.button")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setImporting(true)}>
            <Upload /> {t("members.importCsv")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ImportMembersDialog orgId={orgId} open={importing} onOpenChange={setImporting} />
    </>
  );
}
