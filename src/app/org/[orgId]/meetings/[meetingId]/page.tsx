import { CalendarCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { api, qs } from "@/lib/server/api";
import { can, getMoney, getOrg } from "@/lib/server/data";
import { getT } from "@/i18n/server";
import { monthName } from "@/i18n/core";
import { EmptyState } from "@/components/app/empty-state";
import { FormNote } from "@/components/app/form-bits";
import { LiveRefresh } from "@/components/app/live-refresh";
import { PageHeader } from "@/components/app/page-header";
import type { DayRow, DaySummary } from "@/features/collect-day/collect-day";
import { meetingDate, type Meeting } from "@/features/meetings/format";
import { MeetingMode } from "@/features/meetings/meeting-mode";
import { meetingText, type MeetingMoney } from "@/lib/meeting-text";

export const metadata = { title: "Meeting" };

interface Run {
  meeting: Meeting;
  isToday: boolean;
  started: boolean;
  marks: Record<string, boolean>;
  lately: Record<string, { came: number; of: number }>;
  canManage: boolean;
}

/** Meeting mode: who came, the hapta, then the summary for the group — one screen for the meeting. */
export default async function MeetingPage({ params }: PageProps<"/org/[orgId]/meetings/[meetingId]">) {
  const { orgId, meetingId } = await params;
  if (!/^[a-f0-9]{24}$/.test(meetingId)) notFound();
  const [org, { t, lang }, money] = await Promise.all([getOrg(orgId), getT(), getMoney(orgId)]);
  if (!can(org, "payments.record") || org.status !== "active")
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t("mmode.title")} />
        <FormNote tone="warn">{t("cday.notAllowed")}</FormNote>
      </div>
    );
  const run = await api<Run>(`/orgs/${orgId}/meetings/${meetingId}/run`);
  const day = meetingDate(lang, run.meeting.date);
  if (!run.started || run.meeting.status === "cancelled")
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t("mmode.title")} />
        <EmptyState icon={<CalendarCheck />} title={day} description={t(run.started ? "meetings.cancelled" : "mmode.notYet")} />
      </div>
    );
  const [sheet, summary, dayMoney] = await Promise.all([
    api<{ month: string; rows: DayRow[] }>(`/orgs/${orgId}/collection-sheet${qs({ month: "current" })}`),
    run.isToday ? api<DaySummary>(`/orgs/${orgId}/collect-day`) : null,
    can(org, "payments.view") ? api<MeetingMoney>(`/orgs/${orgId}/meeting-sheet${qs({ date: run.meeting.date.slice(0, 10) })}`).catch(() => null) : null,
  ]);
  const here = sheet.rows.filter((r) => run.marks[r.memberId] === true).length;
  const marked = sheet.rows.filter((r) => r.memberId in run.marks).length;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("mmode.title")} description={day} showOnPhone />
      {/* two people often run the meeting: show each other's marks and entries */}
      {run.isToday && <LiveRefresh everyMs={30_000} />}
      <MeetingMode
        orgId={orgId}
        mandalName={org.name}
        meeting={run.meeting}
        marks={run.marks}
        lately={run.lately}
        rows={sheet.rows}
        summary={summary}
        monthLabel={monthName(lang, sheet.month)}
        methods={org.settings.paymentMethods?.length ? org.settings.paymentMethods : ["cash"]}
        canManage={run.canManage}
        money={dayMoney}
        text={meetingText({ t, money, mandal: org.name, day, here, marked, sheet: dayMoney, decisions: run.meeting.decisions ?? [] })}
      />
    </div>
  );
}
