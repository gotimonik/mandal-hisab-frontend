import Link from "next/link";
import { CheckCircle2, ClipboardCheck, FileSpreadsheet, HandCoins, Lock, LockOpen, ReceiptText, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { api, qs } from "@/lib/server/api";
import { can, getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { IconChip } from "@/components/app/bits";
import { MonthSwitcher } from "@/features/monthly/month-list";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { monthName } from "@/i18n/core";
import type { Tone } from "@/lib/tones";

export const metadata = { title: "Month close" };

interface CloseStatus {
  month: string;
  current: string;
  closedThrough: string | null;
  isClosed: boolean;
  ended: boolean;
  blockers: string[];
  toVerify: number;
  haptaUnpaid: { paise: number; members: number };
  collected: { paise: number; receipts: number };
  cashPaise: number;
  canReopen: boolean;
  canClose: boolean;
}

const addMonths = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
};

function Item({ tone, icon, title, sub, ok, href, cta }: { tone: Tone; icon: ReactNode; title: string; sub?: string; ok?: boolean; href?: string; cta?: string }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]">
      <IconChip tone={ok ? "emerald" : tone}>{ok ? <CheckCircle2 /> : icon}</IconChip>
      <span className="min-w-0 flex-1 text-sm">
        <b className="block">{title}</b>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
      {href && cta && (
        <Link href={href} className="shrink-0 text-sm font-medium text-primary hover:underline">
          {cta}
        </Link>
      )}
    </li>
  );
}

/**
 * Month-end close: a short checklist for a month that has ended, then Close — nothing dated in it
 * (or earlier) can be recorded, changed or reversed after that, until an admin reopens it.
 */
export default async function MonthClosePage({ params, searchParams }: PageProps<"/org/[orgId]/month-close">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const want = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : undefined;
  const [org, s, money, { t, lang }] = await Promise.all([getOrg(orgId), api<CloseStatus>(`/orgs/${orgId}/month-close${qs({ month: want })}`), getMoney(orgId), getT()]);
  const name = monthName(lang, s.month);
  const base = `/org/${orgId}/month-close`;
  const admin = can(org, "org.settings.manage") && org.status === "active";

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("mclose.title")} description={t("mclose.desc")} />
      <div className="mb-4">
        <MonthSwitcher month={s.month} label={name} base={base} prev={addMonths(s.month, -1)} next={addMonths(s.month, 1)} />
      </div>

      <section className={cn("mb-4 flex items-center gap-3 rounded-2xl p-4 ring-1", s.isClosed ? "bg-emerald-500/10 ring-emerald-500/25" : "bg-amber-500/10 ring-amber-500/25")}>
        {s.isClosed ? <Lock className="size-6 text-emerald-700" /> : <LockOpen className="size-6 text-amber-700" />}
        <div className="min-w-0 flex-1 text-sm">
          <b className="block text-[15px]">{s.isClosed ? t("mclose.closed", { month: name }) : s.ended ? t("mclose.open", { month: name }) : t("mclose.notEnded", { month: name })}</b>
          <span className="text-xs text-muted-foreground">{s.closedThrough ? t("mclose.closedThrough", { month: monthName(lang, s.closedThrough) }) : t("mclose.noneClosed")}</span>
        </div>
      </section>

      {!s.isClosed && (
        <ul className="mb-4 flex flex-col gap-2">
          <Item tone="indigo" icon={<ClipboardCheck />} ok={s.toVerify === 0} title={s.toVerify ? t("mclose.toVerify", { n: s.toVerify }) : t("mclose.verified")} sub={s.toVerify ? t("mclose.toVerifySub") : undefined} href={s.toVerify ? `/org/${orgId}/collections?status=pending` : undefined} cta={t("mclose.verify")} />
          <Item tone="rose" icon={<HandCoins />} ok={s.haptaUnpaid.paise === 0} title={s.haptaUnpaid.paise ? t("mclose.unpaid", { amount: money.fmt(s.haptaUnpaid.paise), n: s.haptaUnpaid.members }) : t("mclose.allPaid")} sub={s.haptaUnpaid.paise ? t("mclose.unpaidSub") : undefined} href={`/org/${orgId}/monthly?month=${s.month}`} cta={t("mclose.see")} />
          <Item tone="sky" icon={<ReceiptText />} title={t("mclose.collected", { amount: money.fmt(s.collected.paise), n: s.collected.receipts })} />
          <Item tone="emerald" icon={<Wallet />} title={t("mclose.cash", { amount: money.fmt(s.cashPaise) })} sub={t("mclose.cashSub")} href={`/org/${orgId}/tools/cash-count`} cta={t("mclose.count")} />
          <Item tone="violet" icon={<FileSpreadsheet />} title={t("mclose.share")} sub={t("mclose.shareSub")} href={`/org/${orgId}/members/sheet`} cta={t("mclose.open2")} />
        </ul>
      )}

      {admin && s.canClose && (
        <ActionButton
          path={`/orgs/${orgId}/month-close`}
          body={{ month: s.month }}
          variant="default"
          size="default"
          successMessage={t("mclose.done", { month: name })}
          confirm={{ title: t("mclose.confirmQ", { month: name }), description: t("mclose.confirmD"), confirmLabel: t("mclose.close", { month: name }) }}
        >
          <Lock /> {t("mclose.close", { month: name })}
        </ActionButton>
      )}
      {admin && !s.isClosed && !s.canClose && s.ended && <p className="text-sm text-muted-foreground">{t("mclose.cantYet")}</p>}
      {admin && s.canReopen && (
        <ActionButton
          path={`/orgs/${orgId}/month-close/reopen`}
          body={{ month: s.month }}
          successMessage={t("mclose.reopened", { month: name })}
          confirm={{ title: t("mclose.reopenQ", { month: name }), description: t("mclose.reopenD"), confirmLabel: t("mclose.reopen"), reason: "required" }}
        >
          <LockOpen /> {t("mclose.reopen")}
        </ActionButton>
      )}
      {!admin && <p className="text-sm text-muted-foreground">{t("mclose.adminOnly")}</p>}
    </div>
  );
}
