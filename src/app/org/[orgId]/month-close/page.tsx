import { notFound } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Lock, LockOpen } from "lucide-react";
import { api } from "@/lib/server/api";
import { can, getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { EmptyState } from "@/components/app/empty-state";
import { ProgressBar } from "@/components/app/bits";
import { MonthSwitcher } from "@/features/monthly/month-list";
import { getRoutine, StepBody, stepHref, stepText } from "@/features/monthly/routine";
import { SummaryShare } from "@/features/monthly/summary-share";
import { monthSummaryText, type MonthCash } from "@/lib/month-summary-text";
import { addMonthsYM } from "@/lib/months";
import { getT } from "@/i18n/server";
import { monthName } from "@/i18n/core";

export const metadata = { title: "Month routine" };

/**
 * The month, step by step: collect, remind, check payments, match the cash, send the summary,
 * close. The steps tick themselves off from the hisab. Closing locks the month (and every month
 * before it) until an admin reopens it.
 */
export default async function MonthRoutinePage({ params, searchParams }: PageProps<"/org/[orgId]/month-close">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const want = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : undefined;
  const [org, r, money, { t, lang }] = await Promise.all([getOrg(orgId), getRoutine(orgId, want), getMoney(orgId), getT()]);
  if (org.myRole === "member") notFound();
  if (!r) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t("routine.title")} />
        <EmptyState icon={<Lock />} title={t("routine.title")} description={t("routine.notReady")} />
      </div>
    );
  }
  const name = monthName(lang, r.month);
  const live = org.status === "active";
  const admin = can(org, "org.settings.manage") && live;
  const report = can(org, "reports.view") && can(org, "payments.record") && live ? await api<{ cash: MonthCash }>(`/orgs/${orgId}/monthly-report?month=${r.month}`).catch(() => null) : null;
  const message = report && monthSummaryText({ t, lang, money, mandal: org.name, month: r.month, cash: report.cash, left: { members: r.collect.leftMembers, paise: r.collect.leftPaise } });
  const done = r.steps.filter((s) => s.state === "done").length;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("routine.title")} description={t("routine.desc")} />
      <div className="mb-3">
        <MonthSwitcher month={r.month} label={name} base={`/org/${orgId}/month-close`} prev={addMonthsYM(r.month, -1)} next={addMonthsYM(r.month, 1)} />
      </div>
      <div className="mb-4 px-1">
        <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
          {done === r.steps.length && <CheckCircle2 className="size-5 text-success" />}
          {done === r.steps.length ? t("routine.allDone", { month: name }) : t("routine.progress", { a: done, b: r.steps.length })}
        </p>
        <ProgressBar value={(done / r.steps.length) * 100} className="h-2" barClassName="bg-emerald-500" label={t("routine.progress", { a: done, b: r.steps.length })} />
      </div>

      <ol className="mb-5 divide-y overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
        {r.steps.map((s) => {
          const href = stepHref(s.key, r, orgId);
          const share = s.key === "summary" && message;
          const body = <StepBody step={s} r={r} next={r.next === s.key} text={stepText(s.key, r, { t, lang, money })} opens={!!href || !!share} />;
          return (
            <li key={s.key} aria-current={r.next === s.key ? "step" : undefined}>
              {href ? (
                <Link href={href} className="block active:bg-muted">
                  {body}
                </Link>
              ) : share ? (
                <SummaryShare orgId={orgId} month={r.month} text={message}>
                  {body}
                </SummaryShare>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ol>

      {admin && r.close.canClose && (
        <ActionButton
          path={`/orgs/${orgId}/month-close`}
          body={{ month: r.month }}
          variant={r.next === "close" ? "default" : "outline"}
          size="lg"
          className="w-full"
          successMessage={t("mclose.done", { month: name })}
          confirm={{ title: t("mclose.confirmQ", { month: name }), description: t("mclose.confirmD"), confirmLabel: t("mclose.close", { month: name }) }}
        >
          <Lock /> {t("mclose.close", { month: name })}
        </ActionButton>
      )}
      {admin && r.close.canReopen && (
        <ActionButton
          path={`/orgs/${orgId}/month-close/reopen`}
          body={{ month: r.month }}
          successMessage={t("mclose.reopened", { month: name })}
          confirm={{ title: t("mclose.reopenQ", { month: name }), description: t("mclose.reopenD"), confirmLabel: t("mclose.reopen"), reason: "required" }}
        >
          <LockOpen /> {t("mclose.reopen")}
        </ActionButton>
      )}
      <p className="mt-3 px-1 text-[13px] text-muted-foreground">
        {r.close.closedThrough ? t("mclose.closedThrough", { month: monthName(lang, r.close.closedThrough) }) : t("mclose.noneClosed")}
        {!admin && ` · ${t("mclose.adminOnly")}`}
      </p>
    </div>
  );
}
