"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, Check, CheckCircle2, EyeOff, Loader2, PencilLine, UserPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/app/action-button";
import { FormDialog } from "@/components/app/form-dialog";
import { FormError } from "@/components/app/field";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { apiMutate } from "@/lib/api-client";
import { hapticSuccess } from "@/lib/native-plugins";
import { formatDate, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { askText, leader, optionsOf, resultText, type Poll } from "./types";

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** One question: vote with a tap; then the result, who voted what (open voting), and the admin's tools. */
export function PollCard({ p, orgId, mandal, manage, link }: { p: Poll; orgId: string; mandal: string; manage: boolean; /** this page, for the message to the group */ link: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [changing, setChanging] = useState(false);
  /** a secret vote can't be changed: asked once more before it is sent */
  const [sure, setSure] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names = optionsOf(p, t);
  const path = `/orgs/${orgId}/polls/${p._id}`;
  const voting = p.canVote && (!p.iVoted || changing);
  const total = p.counts?.reduce((a, b) => a + b, 0) ?? 0;
  const best = p.counts ? leader(p.counts) : null;
  const lastDay = p.endsOn.slice(0, 10) === todayISO();

  const vote = (option: number) =>
    start(async () => {
      setError(null);
      const r = await apiMutate({ path: `${path}/vote`, body: { option } });
      setSure(null);
      if (!r.ok) return setError(r.error);
      hapticSuccess();
      toast.success(t("vote.thanks"));
      setChanging(false);
      router.refresh();
    });

  return (
    <article className={cn("flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]", p.canVote && !p.iVoted && "ring-2 ring-violet-400/50", p.state === "cancelled" && "opacity-70")}>
      <div>
        <h3 className="text-lg leading-snug font-bold break-words">{p.question}</h3>
        {p.details && <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">{p.details}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
          <span>{p.state === "cancelled" ? t("vote.withdrawn") : p.state === "closed" ? t("vote.over") : lastDay ? t("vote.lastToday") : t("vote.until", { date: formatDate(p.endsOn) })}</span>
          {p.state !== "cancelled" && <span>· {t("vote.votedOf", { n: p.voted, of: p.of })}</span>}
          {p.secret && (
            <span className="inline-flex items-center gap-1">
              · <EyeOff className="size-3.5" /> {t("vote.secretTag")}
            </span>
          )}
        </p>
        {p.state === "cancelled" && p.cancelReason && <p className="mt-1 text-sm">{p.cancelReason}</p>}
      </div>
      <FormError message={error} />

      {voting &&
        (sure === null ? (
          <div className={cn("grid gap-2", names.length === 2 && names.every((n) => n.length < 14) ? "grid-cols-2" : "grid-cols-1")}>
            {names.map((n, i) => (
              <button key={i} type="button" disabled={pending} onClick={() => (p.secret ? setSure(i) : vote(i))} className={cn("flex min-h-13 items-center justify-center gap-2 rounded-2xl px-3 py-2 text-base font-bold ring-1 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60", p.mine === i ? "bg-primary text-primary-foreground ring-primary" : "bg-primary/8 text-primary ring-primary/20 hover:bg-primary/15 active:bg-primary/20")}>
                {p.mine === i && <Check className="size-5 shrink-0" />}
                <span className="min-w-0 break-words">{n}</span>
              </button>
            ))}
          </div>
        ) : (
          <div role="alert" className="flex flex-col gap-3 rounded-2xl bg-amber-500/10 p-3 ring-1 ring-amber-500/25">
            <p className="text-sm">{t("vote.sure", { choice: names[sure] })}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => setSure(null)}>
                {t("vote.back")}
              </Button>
              <Button type="button" disabled={pending} onClick={() => vote(sure)}>
                {pending ? <Loader2 className="animate-spin" /> : <Check />} {t("vote.confirm")}
              </Button>
            </div>
          </div>
        ))}

      {!voting && p.iVoted && p.state === "open" && (
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="size-4" /> {p.mine !== null ? t("vote.yours", { choice: names[p.mine] }) : t("vote.youVoted")}
          {p.canVote && (
            <Button type="button" size="xs" variant="ghost" className="text-primary" onClick={() => setChanging(true)}>
              <PencilLine /> {t("vote.change")}
            </Button>
          )}
        </p>
      )}
      {!p.counts && p.state === "open" && !voting && p.secret && <p className="text-sm text-muted-foreground">{t("vote.secretLater")}</p>}

      {p.counts && !voting && (
        <ul className="flex flex-col gap-2">
          {names.map((n, i) => (
            <li key={i} className="relative overflow-hidden rounded-xl bg-muted/70">
              <span aria-hidden className={cn("absolute inset-y-0 left-0", i === best ? "bg-emerald-500/25" : "bg-primary/12")} style={{ width: `${pct(p.counts![i], total)}%` }} />
              <span className="relative flex min-h-11 items-center justify-between gap-3 px-3 py-1.5 text-sm">
                <span className={cn("min-w-0 break-words", i === best && "font-bold")}>{n}</span>
                <span className="shrink-0 tabular-nums">
                  <b>{p.counts![i]}</b> <span className="text-muted-foreground">· {pct(p.counts![i], total)}%</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {p.votes && p.votes.length > 0 && !voting && (
        <details className="group text-sm">
          <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-primary">{t("vote.who")}</summary>
          <dl className="mt-1 flex flex-col gap-2">
            {names.map((n, i) => {
              const list = p.votes!.filter((v) => v.option === i);
              return list.length ? (
                <div key={i}>
                  <dt className="font-semibold">{n}</dt>
                  <dd className="text-muted-foreground">{list.map((v) => (v.entered ? t("vote.enteredBy", { name: v.name }) : v.name)).join(", ")}</dd>
                </div>
              ) : null;
            })}
          </dl>
        </details>
      )}

      {manage && p.state === "open" && (
        <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
          {!!p.waiting?.length && (
            <details className="text-sm">
              <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-primary">{t("vote.notYet", { n: p.waiting.length })}</summary>
              <p className="mt-1 text-muted-foreground">{p.waiting.map((w) => w.name).join(", ")}</p>
            </details>
          )}
          <div className="flex flex-wrap gap-2">
            {!!p.waiting?.some((w) => !w.enter) && (
              <ActionButton path={`${path}/remind`} successMessage={t("vote.reminded")}>
                <Bell /> {t("vote.remind")}
              </ActionButton>
            )}
            {!!p.waiting?.some((w) => w.enter) && <EnterVotes p={p} path={path} names={names} />}
            <WhatsAppButton text={askText(p, mandal, t, link)} label={t("vote.toGroup")} />
            <ActionButton path={`${path}/close`} successMessage={t("vote.closed")} confirm={{ title: t("vote.closeQ"), description: t("vote.closeD"), confirmLabel: t("vote.close") }}>
              {t("vote.close")}
            </ActionButton>
            <ActionButton path={`${path}/cancel`} variant="ghost" successMessage={t("vote.withdrawn")} confirm={{ title: t("vote.cancelQ"), description: t("vote.cancelD"), reason: "optional", reasonLabel: t("meetings.cancelReason"), destructive: true, confirmLabel: t("vote.cancel") }}>
              {t("vote.cancel")}
            </ActionButton>
          </div>
        </div>
      )}
      {p.state === "closed" && p.counts && <WhatsAppButton text={resultText(p, mandal, t)} label={t("vote.shareResult")} className="self-start" />}
    </article>
  );
}

/** Members without the app: the admin asks them and enters what they said. */
function EnterVotes({ p, path, names }: { p: Poll; path: string; names: string[] }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const enter = (memberId: string, option: number, name: string) =>
    start(async () => {
      setError(null);
      const r = await apiMutate({ path: `${path}/enter`, body: { memberId, option } });
      if (!r.ok) return setError(r.error);
      toast.success(`${name}: ${names[option]}`);
      router.refresh();
    });
  return (
    <FormDialog trigger={<><UserPen /> {t("vote.enter")}</>} triggerVariant="outline" triggerSize="sm" title={t("vote.enterTitle")} description={t("vote.enterDesc")} icon={<UserPen />} tone="violet">
      <FormError message={error} />
      <ul className="flex flex-col divide-y divide-border/60">
        {p.waiting
          ?.filter((w) => w.enter)
          .map((w) => (
            <li key={w.memberId} className="flex flex-col gap-2 py-3">
              <span className="font-semibold">{w.name}</span>
              <span className="flex flex-wrap gap-2">
                {names.map((n, i) => (
                  <Button key={i} type="button" variant="outline" disabled={pending} aria-label={`${w.name}: ${n}`} onClick={() => enter(w.memberId, i, w.name)}>
                    {n}
                  </Button>
                ))}
              </span>
            </li>
          ))}
      </ul>
    </FormDialog>
  );
}
