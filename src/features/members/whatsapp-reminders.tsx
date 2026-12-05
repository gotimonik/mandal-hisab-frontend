"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Check, ChevronDown, Copy, Share2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/app/form-dialog";
import { FormNote } from "@/components/app/form-bits";
import { WhatsAppButton, WhatsAppIcon } from "@/components/app/whatsapp-button";
import { useMoney } from "@/components/app/currency";
import { groupReminder, memberReminder, type ReminderContext, type ReminderRow } from "@/lib/reminder-text";
import { waLink, waNumber } from "@/lib/whatsapp";
import { monthName } from "@/i18n/core";
import { useLang, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

type Ctx = Omit<ReminderContext, "t" | "lang" | "money">;

/** past this a WhatsApp link can arrive without its text on some phones: Copy is the safe way then */
const LONG = 3500;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The message, as it will look, with Share / Open WhatsApp / Copy under it. */
function MessageBox({ text, phone }: { text: string; phone?: string | null }) {
  const t = useT();
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="flex flex-col gap-3">
      <pre className="max-h-[50vh] overflow-auto rounded-xl bg-emerald-500/6 p-3 text-[13px] leading-relaxed whitespace-pre-wrap ring-1 ring-emerald-500/20 font-sans">{text}</pre>
      {text.length > LONG && <FormNote tone="warn">{t("remind.long")}</FormNote>}
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button type="button" onClick={() => navigator.share({ text }).catch(() => undefined)}>
            <Share2 /> {t("remind.share")}
          </Button>
        )}
        <a href={waLink(phone, text)} target="_blank" rel="noopener noreferrer" className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold", canShare ? "text-emerald-700 ring-1 ring-emerald-500/30 hover:bg-emerald-500/8 dark:text-emerald-300" : "bg-emerald-600 text-white hover:bg-emerald-700")}>
          <WhatsAppIcon /> {t("remind.openWa")}
        </a>
        <Button type="button" variant="outline" onClick={async () => (await copyText(text)) && toast.success(t("remind.copied"))}>
          <Copy /> {t("remind.copy")}
        </Button>
      </div>
    </div>
  );
}

/**
 * WhatsApp reminders from the collection sheet: the whole list for the Mandal's group, and each
 * member's own sectioned message (earlier dues, this month, total), one after another.
 */
export function WhatsAppReminders({ orgId, rows, ctx }: { orgId: string; rows: ReminderRow[]; ctx: Ctx }) {
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  const c: ReminderContext = useMemo(() => ({ ...ctx, t, lang, money }), [ctx, t, lang, money]);
  const [namePaid, setNamePaid] = useState(false);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [openRow, setOpenRow] = useState<string | null>(null);
  const due = rows.filter((r) => r.totalPaise > 0);
  const group = useMemo(() => groupReminder(rows, c, { namePaid }), [rows, c, namePaid]);
  const month = monthName(lang, ctx.month);

  return (
    <div className="no-print mb-4 flex flex-wrap gap-2">
      <FormDialog
        trigger={
          <>
            <Users /> {t("remind.groupButton")}
          </>
        }
        triggerVariant="outline"
        triggerClassName="text-emerald-700 dark:text-emerald-300"
        title={t("remind.groupTitle")}
        description={t("remind.groupDesc")}
        icon={<WhatsAppIcon />}
        tone="emerald"
        wide
        openParam="wa"
      >
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={namePaid} onChange={(e) => setNamePaid(e.target.checked)} />
          {t("remind.namePaid")}
        </label>
        <MessageBox text={group} />
      </FormDialog>

      <FormDialog
        trigger={
          <>
            <WhatsAppIcon /> {t("remind.oneByOne")}
          </>
        }
        triggerVariant="outline"
        triggerClassName="text-emerald-700 dark:text-emerald-300"
        title={t("remind.oneByOne")}
        description={t("remind.oneByOneDesc")}
        icon={<WhatsAppIcon />}
        tone="emerald"
        wide
        openParam="wa1"
      >
        {due.length === 0 ? (
          <FormNote tone="good">{t("remind.nobody", { month })}</FormNote>
        ) : (
          <>
            <p className="mb-2 text-sm font-semibold">{t("remind.toRemind", { n: due.length })}</p>
            <ul className="flex flex-col divide-y divide-foreground/[0.06] overflow-hidden rounded-xl ring-1 ring-foreground/10">
              {due.map((r) => {
                const text = memberReminder(r, c);
                const phone = waNumber(r.phone);
                const isOpen = openRow === r.memberId;
                const done = sent.has(r.memberId);
                return (
                  <li key={r.memberId} className={cn(done && "bg-emerald-500/5")}>
                    <div className="flex items-center gap-2 px-3 py-2">
                      <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", done ? "bg-emerald-600 text-white" : "ring-1 ring-foreground/20")}>{done && <Check className="size-3" />}</span>
                      <button type="button" onClick={() => setOpenRow(isOpen ? null : r.memberId)} className="flex min-w-0 flex-1 items-center gap-1 text-left" aria-expanded={isOpen}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{r.name}</span>
                          <span className="block text-xs text-muted-foreground tabular-nums">
                            {money.fmt(r.totalPaise)}
                            {r.earlierPaise > 0 && <span className="text-rose-700 dark:text-rose-300"> · {t("collectSheet.colEarlier")} {money.short(r.earlierPaise)}</span>}
                          </span>
                        </span>
                        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} aria-label={t("remind.preview")} />
                      </button>
                      {phone ? (
                        <span onClickCapture={() => setSent((s) => new Set(s).add(r.memberId))}>
                          <WhatsAppButton phone={r.phone} text={text} label={done ? t("remind.sent") : t("wa.remind")} iconOnly={false} size="xs" variant={done ? "ghost" : "outline"} />
                        </span>
                      ) : (
                        <Link href={`/org/${orgId}/members/contacts`} className="shrink-0 text-xs text-muted-foreground underline">
                          {t("remind.noPhone")}
                        </Link>
                      )}
                    </div>
                    {isOpen && (
                      <div className="px-3 pb-3">
                        <MessageBox text={text} phone={r.phone} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </FormDialog>
    </div>
  );
}
