import Link from "next/link";
import { ChevronRight, Vote } from "lucide-react";
import { api } from "@/lib/server/api";
import { IconChip } from "@/components/app/bits";
import { getT } from "@/i18n/server";

/** Home page: a question waiting for this person's vote (nothing when there is none). */
export async function VoteWaiting({ orgId, className }: { orgId: string; className?: string }) {
  const w = await api<{ count: number; first: { question: string } | null }>(`/orgs/${orgId}/polls/waiting`).catch(() => null);
  if (!w?.first) return null;
  const { t } = await getT();
  return (
    <div className={className}>
      <Link href={`/org/${orgId}/votes`} className="flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card ring-2 ring-violet-400/50 active:bg-muted">
        <IconChip tone="violet">
          <Vote />
        </IconChip>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block text-xs font-semibold text-violet-700 dark:text-violet-300">{w.count > 1 ? t("vote.needN", { n: w.count }) : t("vote.need")}</span>
          <span className="line-clamp-2 font-semibold break-words">{w.first.question}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </Link>
    </div>
  );
}
