"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { FormDialog } from "@/components/app/form-dialog";
import { MessageBox } from "@/features/members/whatsapp-reminders";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";

/** The "send the summary" step: tapping it shows the ready message; once it is shared the step is done. */
export function SummaryShare({ orgId, month, text, children }: { orgId: string; month: string; text: string; children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const sent = async () => {
    const r = await apiMutate({ path: `/orgs/${orgId}/month-routine`, body: { month, summarySent: true } });
    if (r.ok) router.refresh();
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="block w-full active:bg-muted">
        {children}
      </button>
      <FormDialog trigger={null} open={open} onOpenChange={setOpen} title={t("routine.msgTitle")} description={t("routine.msgDesc")} icon={<Send />} tone="emerald">
        <MessageBox text={text} onSent={() => void sent()} />
      </FormDialog>
    </>
  );
}
