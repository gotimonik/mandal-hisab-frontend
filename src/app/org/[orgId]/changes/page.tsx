import { History, Undo2 } from "lucide-react";
import { api } from "@/lib/server/api";
import { getMoney } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { IconChip } from "@/components/app/bits";
import { formatDateTime } from "@/lib/format";
import { getT } from "@/i18n/server";
import { monthName, type Key } from "@/i18n/core";

export const metadata = { title: "Changes" };

interface Change {
  _id: string;
  at: string;
  action: string;
  by: string | null;
  member: string | null;
  amountPaise: number | null;
  ref: string | null;
  reason: string | null;
  closedThrough: string | null;
}

/**
 * Every correction in the Mandal, for everyone to see: reversed or cancelled money, savings
 * adjustments, waived hapta, closed and reopened months — who, when, for whom and why.
 */
export default async function ChangesPage({ params }: PageProps<"/org/[orgId]/changes">) {
  const { orgId } = await params;
  const [{ items }, money, { t, lang }] = await Promise.all([api<{ items: Change[] }>(`/orgs/${orgId}/changes`), getMoney(orgId), getT()]);
  const line = (c: Change) => {
    const key = `chg.a.${c.action.replace(/\./g, "_")}` as Key;
    const text = t(key, { member: c.member ?? t("chg.someone"), amount: c.amountPaise != null ? money.fmt(Math.abs(c.amountPaise)) : "", ref: c.ref ?? "", month: c.closedThrough ? monthName(lang, c.closedThrough.slice(0, 7)) : "" });
    return text === key ? c.action : text;
  };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("chg.title")} description={t("chg.desc")} />
      {items.length === 0 ? (
        <EmptyState icon={<History />} title={t("chg.none")} description={t("chg.noneDesc")} />
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((c) => (
            <li key={c._id} className="flex items-start gap-3 rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]">
              <IconChip tone={c.action.startsWith("month.") ? "sky" : "amber"} size="sm">
                {c.action.startsWith("month.") ? <History /> : <Undo2 />}
              </IconChip>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium break-words">{line(c)}</p>
                {c.reason && <p className="mt-0.5 break-words text-muted-foreground">“{c.reason}”</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(c.at)}
                  {c.by ? ` · ${t("chg.by", { who: c.by })}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
