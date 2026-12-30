import Link from "next/link";
import { Check, ChevronRight, Handshake, X } from "lucide-react";
import { api } from "@/lib/server/api";
import { ActionButton } from "@/components/app/action-button";
import { IconChip, SectionTitle } from "@/components/app/bits";
import { Rows } from "@/features/my/frame";
import { formatDate } from "@/lib/format";
import type { MoneyFmt } from "@/lib/currency";
import type { GuarantorAsk } from "@/lib/types";
import { getT } from "@/i18n/server";

interface Guarantees {
  asks: { _id: string; name: string; amountPaise: number; purpose: string | null; status: GuarantorAsk["status"] }[];
  active: { _id: string; name: string; principalPaise: number; outstandingPaise: number; date: string }[];
}
const read = (orgId: string) => api<Guarantees>(`/orgs/${orgId}/me/guarantees`).catch(() => null);

/** On "My upad": who asks me to stand guarantor, and the upads I stand for now. */
export async function MyGuarantees({ orgId, money, live }: { orgId: string; money: MoneyFmt; live: boolean }) {
  const [g, { t }] = await Promise.all([read(orgId), getT()]);
  if (!g || (!g.asks.length && !g.active.length)) return null;
  return (
    <>
      {g.asks.map((a) => {
        const amount = money.fmt(a.amountPaise);
        const no = (
          <ActionButton path={`/orgs/${orgId}/me/guarantees/${a._id}`} body={{ agree: false }} successMessage={t("guar.saidNo")} className="flex-1" confirm={{ title: t("guar.noQ", { name: a.name }), description: t("guar.noD"), confirmLabel: t("guar.no") }}>
            <X /> {t("guar.no")}
          </ActionButton>
        );
        return (
          <section key={a._id} aria-label={t("guar.asksYou", { name: a.name })} className="mb-4 rounded-2xl bg-card p-4 shadow-card ring-2 ring-violet-400/50">
            <div className="flex items-start gap-3">
              <IconChip tone="violet">
                <Handshake />
              </IconChip>
              <div className="min-w-0 flex-1">
                <p className="text-base leading-snug font-bold">{t("guar.asksYou", { name: a.name })}</p>
                <p className="text-sm text-muted-foreground">{[t("guar.forUpad", { amount }), a.purpose].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            {a.status === "asked" ? (
              <>
                <p className="mt-2.5 text-sm">{t("guar.meaning", { name: a.name })}</p>
                {live && (
                  <div className="mt-3 flex gap-2 [&_button]:h-11">
                    {no}
                    <ActionButton path={`/orgs/${orgId}/me/guarantees/${a._id}`} body={{ agree: true }} variant="default" successMessage={t("guar.saidYes")} className="flex-1" confirm={{ title: t("guar.yesQ", { name: a.name, amount }), description: t("guar.meaning", { name: a.name }), confirmLabel: t("guar.yes") }}>
                      <Check /> {t("guar.yes")}
                    </ActionButton>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{t(a.status === "agreed" ? "guar.youAgreed" : "guar.youDeclined")}</p>
                {live &&
                  (a.status === "agreed" ? (
                    <div className="flex">{no}</div>
                  ) : (
                    <ActionButton path={`/orgs/${orgId}/me/guarantees/${a._id}`} body={{ agree: true }} successMessage={t("guar.saidYes")} confirm={{ title: t("guar.yesQ", { name: a.name, amount }), description: t("guar.meaning", { name: a.name }), confirmLabel: t("guar.yes") }}>
                      <Check /> {t("guar.yes")}
                    </ActionButton>
                  ))}
              </div>
            )}
          </section>
        );
      })}
      {g.active.length > 0 && (
        <section className="mb-5">
          <SectionTitle>{t("guar.youStand")}</SectionTitle>
          <Rows>
            {g.active.map((l) => (
              <li key={l._id} className="flex items-center justify-between gap-3 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold break-words">{l.name}</span>
                  <span className="block text-xs text-muted-foreground">{t("guar.takenOn", { amount: money.fmt(l.principalPaise), date: formatDate(l.date) })}</span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block tabular-nums">{money.short(l.outstandingPaise)}</b>
                  <span className="block text-xs text-muted-foreground">{t("guar.left")}</span>
                </span>
              </li>
            ))}
          </Rows>
        </section>
      )}
    </>
  );
}

/** Home page: someone waits for my answer (nothing when nobody does). */
export async function GuarantorAsked({ orgId, className }: { orgId: string; className?: string }) {
  const g = await read(orgId);
  const first = g?.asks.find((a) => a.status === "asked");
  if (!first) return null;
  const { t } = await getT();
  return (
    <div className={className}>
      <Link href={`/org/${orgId}/my/upad`} className="flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card ring-2 ring-violet-400/50 active:bg-muted">
        <IconChip tone="violet">
          <Handshake />
        </IconChip>
        <span className="min-w-0 flex-1 text-sm font-semibold break-words">{t("guar.asksYou", { name: first.name })}</span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </Link>
    </div>
  );
}
