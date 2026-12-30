import { Bell, CalendarCheck, Vote, CalendarClock, HandCoins, Landmark, Lock, Percent, Receipt, UserPlus, Wallet } from "lucide-react";
import { api, qs } from "@/lib/server/api";
import type { Notification } from "@/lib/types";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { PushStatus } from "@/components/app/push-status";
import { ActionButton } from "@/components/app/action-button";
import { CountPill, IconChip } from "@/components/app/bits";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { OpenNotificationLink } from "@/features/notifications/open-link";
import { Pagination } from "@/components/app/pagination";
import type { Tone } from "@/lib/tones";

import { getT } from "@/i18n/server";

export const metadata = { title: "Notifications" };

/** Icon and colour by what the notification is about (prefix of its type, e.g. "payment.verified"). */
const LOOK: Record<string, { tone: Tone; icon: React.ReactNode }> = {
  payment: { tone: "emerald", icon: <HandCoins /> },
  installment: { tone: "indigo", icon: <CalendarClock /> },
  scheme: { tone: "indigo", icon: <CalendarClock /> },
  expense: { tone: "pink", icon: <Receipt /> },
  loan: { tone: "violet", icon: <Landmark /> },
  interest: { tone: "violet", icon: <Percent /> },
  withdrawal: { tone: "rose", icon: <Wallet /> },
  membership: { tone: "sky", icon: <UserPlus /> },
  settlement: { tone: "amber", icon: <Lock /> },
  poll: { tone: "violet", icon: <Vote /> },
  meeting: { tone: "sky", icon: <CalendarCheck /> },
  fundLoan: { tone: "orange", icon: <HandCoins /> },
  upadRequest: { tone: "orange", icon: <HandCoins /> },
  upadClaim: { tone: "orange", icon: <HandCoins /> },
};
const look = (type: string) => LOOK[type.split(".")[0]] ?? { tone: "slate" as Tone, icon: <Bell /> };

export default async function NotificationsPage({ params, searchParams }: PageProps<"/org/[orgId]/notifications">) {
  const { orgId } = await params;
  const { t } = await getT();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const data = await api<{ items: Notification[]; unread: number; total: number; page: number; pageSize: number }>(`/notifications${qs({ orgId, page, pageSize: 30 })}`);
  return (
    <>
      <PageHeader
        title={t("aud.n.title")}
        description={
          data.unread > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <CountPill n={data.unread} tone="indigo" /> {t("aud.n.unread")}
            </span>
          ) : (
            t("aud.n.none")
          )
        }
        actions={
          data.unread > 0 ? (
            <ActionButton path="/notifications/read" body={{ ids: "all" }} successMessage={t("aud.n.allRead")}>
              {t("aud.n.markAll")}
            </ActionButton>
          ) : null
        }
      />
      <PushStatus />
      {data.items.length === 0 ? (
        <EmptyState icon={<Bell />} title={t("aud.n.caughtUp")} description={t("aud.n.caughtUpD")} />
      ) : (
        <ul className="flex flex-col gap-2" aria-label={t("aud.n.title")}>
          {data.items.map((n) => {
            const lk = look(n.type);
            const unread = !n.readAt;
            return (
              <li key={n._id} className={cn("rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]", unread && "bg-primary/[0.04] ring-2 ring-primary/25")}>
                <div className="flex items-start gap-3">
                  <span className="relative">
                    <IconChip tone={lk.tone}>{lk.icon}</IconChip>
                    {unread && <span aria-label={t("aud.n.unreadAria")} className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-card" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm", unread ? "font-bold" : "font-semibold text-foreground/85")}>{n.title}</p>
                    <p className="text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                  </div>
                </div>
                {(n.link || unread) && (
                  <div className="mt-2 flex items-center justify-end gap-1">
                    {unread && (
                      <ActionButton path="/notifications/read" body={{ ids: [n._id] }} size="xs" variant="ghost" successMessage={t("aud.n.marked")}>
                        {t("aud.n.mark")}
                      </ActionButton>
                    )}
                    {n.link && (
                      <OpenNotificationLink id={n._id} href={n.link} unread={unread} />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {data.total > 0 && <Pagination page={page} pageSize={30} total={data.total} baseHref={`/org/${orgId}/notifications`} params={{}} />}
    </>
  );
}
