"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Ellipsis, Link2, LogOut, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MemberLinkDialog } from "@/features/members/member-link-dialog";
import { LeaveMandalDialog } from "@/features/members/membership-dialogs";
import { RemoveMemberDialog } from "@/features/members/remove-member-dialog";
import { useT } from "@/i18n/client";

type Which = "link" | "leave" | "remove";

/** A member's page: what is needed only now and then (statement, hisab link, leaving, removing), behind one button. */
export function MemberMoreMenu({
  orgId,
  member,
  mandalName,
  accounts,
  canLink,
  canLeave,
  canRemove,
}: {
  orgId: string;
  member: { _id: string; name: string; phone?: string | null };
  mandalName: string;
  accounts: { _id: string; name: string; balancePaise: number }[];
  canLink: boolean;
  canLeave: boolean;
  canRemove: boolean;
}) {
  const t = useT();
  const [which, setWhich] = useState<Which | null>(null);
  const dialog = (w: Which) => ({ open: which === w, onOpenChange: (o: boolean) => setWhich(o ? w : null) });
  const item = "min-h-10 gap-2.5 px-2.5 md:min-h-9";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          <Ellipsis /> {t("members.more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem className={item} render={<Link href={`/org/${orgId}/members/${member._id}/year`} />}>
            <CalendarDays /> {t("ystmt.button")}
          </DropdownMenuItem>
          {canLink && (
            <DropdownMenuItem className={item} onClick={() => setWhich("link")}>
              <Link2 /> {t("mlink.button")}
            </DropdownMenuItem>
          )}
          {(canLeave || canRemove) && <DropdownMenuSeparator />}
          {canLeave && (
            <DropdownMenuItem className={item} onClick={() => setWhich("leave")}>
              <LogOut /> {t("mship.leave")}
            </DropdownMenuItem>
          )}
          {canRemove && (
            <DropdownMenuItem className={item} variant="destructive" onClick={() => setWhich("remove")}>
              <Trash2 /> {t("mship.remove")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {canLink && <MemberLinkDialog orgId={orgId} memberId={member._id} memberName={member.name} phone={member.phone} mandalName={mandalName} {...dialog("link")} />}
      {canLeave && <LeaveMandalDialog memberId={member._id} memberName={member.name} accounts={accounts} {...dialog("leave")} />}
      {canRemove && <RemoveMemberDialog orgId={orgId} memberId={member._id} memberName={member.name} {...dialog("remove")} />}
    </>
  );
}
