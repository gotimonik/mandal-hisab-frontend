import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Clock, Lock, Phone, ReceiptText, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/server/api";
import { LinkUpadRequest } from "@/features/public/link-upad-request";
import { moneyFmt } from "@/lib/currency";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/dicts";
import { isLang, monthName, type Key, type Lang } from "@/i18n/core";

export const metadata: Metadata = { title: "Hisab", robots: { index: false, follow: false } };

interface MemberHisab {
  asOf: string;
  mandal: { name: string; city: string | null; logoUrl: string | null; currency: string; contactPhone: string | null };
  member: { name: string; membershipNumber: string; shares: number; status: string; joiningDate: string };
  savingsPaise: number;
  /** "income": hapta is the Mandal's money, so savings stay 0 and the member's part is their share */
  haptaTreatment?: "member_savings" | "income";
  /** if the Mandal settled today: savings + part of the Mandal's money − upad − interest due */
  standing?: { shares: number; perSharePaise: number; mandalSharePaise: number; savingsPaise: number; upadOwedPaise: number; interestDuePaise: number; netPaise: number };
  haptaPerMonthPaise: number | null;
  haptaDueDay: number | null;
  upads: { number: string; date: string; principalPaise: number; outstandingPaise: number; monthlyRate: string }[];
  upadRequest?: { allowed: boolean; latest: { status: string; amountPaise: number; purpose: string | null; createdAt: string; decidedAt: string | null; reason: string | null; queue?: import("@/lib/types").QueuePlace | null } | null };
  dues: { haptaPaise: number; haptaMonths: string[]; interestPaise: number; installmentPaise: number; totalPaise: number };
  recent: { date: string; kind: string; description?: string; amountPaise: number }[];
}

const LANGS: { code: Lang; label: string }[] = [
  { code: "gu", label: "ગુજરાતી" },
  { code: "hi", label: "हिन्दी" },
  { code: "en", label: "English" },
];

/**
 * A member's own hisab behind the private link the admin sent on WhatsApp: no sign-in, read-only.
 * The language comes from the link (?l=gu, set by the admin's language when it was sent) or the
 * member's choice on the page.
 */
export default async function MemberHisabPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const lang: Lang = isLang(sp.l) ? sp.l : await getLang();
  const t = makeT(lang);
  const h = await api<MemberHisab>(`/public/member-hisab/${encodeURIComponent(token)}`);
  const money = moneyFmt(h.mandal.currency);
  const d = h.dues;
  const st = h.member.status === "active" ? h.standing : undefined;
  // Mandals that keep hapta as their own money: savings are always 0, the share is what counts
  const showSavings = h.haptaTreatment !== "income" || h.savingsPaise !== 0;
  const kind = (k: string) => {
    const key = `savings.kind.${k}` as Key;
    const label = t(key);
    return label === key ? k : label;
  };

  const owe = st ? st.upadOwedPaise + st.interestDuePaise : 0;
  const have = st ? st.savingsPaise + Math.max(0, st.mandalSharePaise) : 0;
  const call = h.mandal.contactPhone;
  const upadOwed = h.upads.reduce((t, u) => t + u.outstandingPaise, 0);
  const tiles = [
    // tiles are narrow: whole rupees (the exact amounts are in the cards below)
    ...(showSavings ? [{ label: t("pub.savings"), value: money.compact(h.savingsPaise) }] : []),
    ...(upadOwed > 0 ? [{ label: t("pub.upadOwed"), value: money.compact(upadOwed) }] : []),
    ...(h.haptaPerMonthPaise ? [{ label: t("pub.monthlyHapta"), value: money.compact(h.haptaPerMonthPaise), sub: h.haptaDueDay ? t("pub.byDay", { day: h.haptaDueDay }) : undefined }] : []),
  ];
  // Insights: plain facts worked out from the hisab
  const insights: { key: string; icon: ReactNode; text: string }[] = [];
  const dearest = [...h.upads].sort((a, b) => Number(b.monthlyRate) - Number(a.monthlyRate))[0];
  if (dearest && dearest.outstandingPaise > 0) {
    const back = Math.min(dearest.outstandingPaise, 1_000_000); // ₹10,000, or what is left
    const saves = Math.round((back * Number(dearest.monthlyRate)) / 100);
    if (saves > 0) insights.push({ key: "return", icon: <TrendingDown className="text-primary" />, text: t("pub.insReturn", { amount: money.short(back), saves: money.short(saves) }) });
  }
  if (d.interestPaise > 0) insights.push({ key: "carry", icon: <Clock className="text-[#9a7414]" />, text: t("pub.insCarry", { amount: money.short(d.interestPaise) }) });
  if (st && st.shares > 0 && st.perSharePaise > 0) insights.push({ key: "share", icon: <TrendingUp className="text-primary" />, text: t("pub.insShare", { per: money.fmt(st.perSharePaise) }) });

  const CARD = "rounded-[22px] bg-card p-[1.125rem] ring-1 ring-border";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 bg-background px-4 pt-4 pb-5">
      <header className="flex items-center justify-between gap-3 px-0.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {h.mandal.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the Mandal's own small logo
            <img src={h.mandal.logoUrl} alt="" className="size-9 shrink-0 rounded-[11px] object-cover" />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-forest text-base font-extrabold text-gold">{h.mandal.name.slice(0, 1).toUpperCase()}</span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{h.mandal.name}</p>
            {h.mandal.city && <p className="truncate text-xs text-muted-foreground capitalize">{h.mandal.city.toLowerCase()}</p>}
          </div>
        </div>
        <nav aria-label={t("pub.lang")} className="flex shrink-0 gap-0.5 rounded-[10px] bg-[#e6ebe7] p-[3px] text-xs">
          {LANGS.map((l) => (
            <Link key={l.code} href={`?l=${l.code}`} aria-current={l.code === lang ? "page" : undefined} className={cn("rounded-lg px-2.5 py-1.5", l.code === lang ? "bg-card font-bold text-foreground" : "text-muted-foreground")}>
              {l.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="px-0.5 pt-1">
        <h1 className="text-2xl font-extrabold tracking-tight">{h.member.name}</h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {t("pub.member", { no: h.member.membershipNumber.replace(/^M0*/, "") })}
          {st && st.shares > 0 ? ` · ${st.shares === 1 ? t("pub.oneShare") : t("pub.nShares", { n: st.shares })}` : ""} · {t("pub.asOf", { date: formatDate(h.asOf) })}
        </p>
      </div>

      {/* the hisab card: what to pay now */}
      <section className="bg-hero relative flex flex-col gap-3.5 overflow-hidden rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-semibold text-white/80">{d.totalPaise > 0 ? t("pub.toPay") : t("pub.status")}</p>
          <span className="text-[11px] font-bold tracking-[0.06em] text-gold uppercase">{t("pub.hisabCard")}</span>
        </div>
        {d.totalPaise > 0 ? (
          <>
            <p className="text-[2.75rem] leading-none font-bold tabular-nums">{money.fmt(d.totalPaise)}</p>
            <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
              {d.haptaPaise > 0 && (
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1">
                  {t("pub.haptaMonths", { months: d.haptaMonths.map((m) => monthName(lang, m, "short")).join(", ") })} · <span className="tabular-nums">{money.fmt(d.haptaPaise)}</span>
                </span>
              )}
              {d.interestPaise > 0 && (
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1">
                  {t("pub.interest")} · <span className="tabular-nums">{money.fmt(d.interestPaise)}</span>
                </span>
              )}
              {d.installmentPaise > 0 && (
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1">
                  {t("pub.installment")} · <span className="tabular-nums">{money.fmt(d.installmentPaise)}</span>
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="flex items-center gap-2 text-lg font-bold">
            <CheckCircle2 className="size-6 text-gold" /> {t("pub.nothing")}
          </p>
        )}
        {call && (
          <a href={`tel:${call}`} className="flex min-h-11 items-center justify-center gap-2 rounded-[14px] bg-white px-4 py-3 text-[0.9375rem] font-extrabold text-indigo-700">
            <Phone className="size-4" /> {t("pub.call")}
          </a>
        )}
      </section>

      {/* at a glance */}
      {tiles.length > 0 && (
        <section className="grid gap-2" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
          {tiles.map((x) => (
            <div key={x.label} className="min-w-0 rounded-2xl bg-card p-3 ring-1 ring-border">
              <p className="truncate text-[11px] text-muted-foreground">{x.label}</p>
              <p className="mt-1 truncate text-lg font-bold tabular-nums">{x.value}</p>
              {x.sub && <p className="truncate text-[11px] text-muted-foreground">{x.sub}</p>}
            </div>
          ))}
        </section>
      )}

      {/* where they stand if the Mandal settled today: a small balance sheet */}
      {st && (
        <section className={cn(CARD, "flex flex-col gap-3.5")}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-extrabold">{t("pub.positionTitle")}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{t("pub.standTitle")}</p>
            </div>
            <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap", st.netPaise >= 0 ? "bg-emerald-500/12 text-emerald-800" : "bg-[#fbecea] text-destructive")}>
              {t(st.netPaise >= 0 ? "pub.toGet" : "pub.toPayTag")}
            </span>
          </div>
          <p className={cn("text-[2.125rem] leading-none font-bold tabular-nums", st.netPaise >= 0 ? "text-emerald-700" : "text-destructive")}>
            {st.netPaise < 0 ? "−" : ""}
            {money.fmt(Math.abs(st.netPaise))}
          </p>
          {(have > 0 || owe > 0) && (
            <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full" aria-hidden>
              {have > 0 && <div className="bg-emerald-600" style={{ flexGrow: have }} />}
              {owe > 0 && <div className="bg-[#d2554a]" style={{ flexGrow: owe }} />}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-2 rounded-[14px] bg-[#eef7f2] p-3">
              <p className="text-[11px] font-bold tracking-[0.05em] text-emerald-700 uppercase">{t("pub.whatHave")}</p>
              {showSavings && <Line label={t("pub.savingsShort")} value={money.short(st.savingsPaise)} />}
              {st.shares > 0 && <Line label={t("pub.shareShort")} value={money.short(st.mandalSharePaise)} />}
              <p className="mt-0.5 border-t border-[#d3e9dd] pt-2 text-[1.0625rem] font-bold text-[#0e6b4a] tabular-nums">{money.fmt(st.savingsPaise + st.mandalSharePaise)}</p>
            </div>
            <div className="flex flex-col gap-2 rounded-[14px] bg-[#fbefed] p-3">
              <p className="text-[11px] font-bold tracking-[0.05em] text-destructive uppercase">{t("pub.whatOwe")}</p>
              <Line label={t("pub.upadShort")} value={money.short(st.upadOwedPaise)} />
              <Line label={t("pub.interestShort")} value={money.short(st.interestDuePaise)} />
              <p className="mt-0.5 border-t border-[#f2d6d2] pt-2 text-[1.0625rem] font-bold text-destructive tabular-nums">{money.fmt(owe)}</p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {st.shares > 0 ? `${t("pub.shareExplain", { n: st.shares, per: money.fmt(st.perSharePaise) })} ` : ""}
            {t("pub.standNote")}
          </p>
        </section>
      )}

      {/* insights */}
      {insights.length > 0 && (
        <section className={cn(CARD, "flex flex-col gap-3")}>
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-[10px] bg-[#fbf3dc] text-[#9a7414]">
              <Sparkles className="size-4" />
            </span>
            <h2 className="font-extrabold">{t("pub.insights")}</h2>
          </div>
          {insights.map((x) => (
            <p key={x.key} className="flex items-start gap-2.5 rounded-[14px] bg-[#f6f8f6] p-3 text-[13px] leading-snug">
              <span className="mt-px shrink-0 [&_svg]:size-[1.125rem]">{x.icon}</span>
              <span>{x.text}</span>
            </p>
          ))}
        </section>
      )}

      {/* upads, like a loan statement */}
      {h.upads.map((u) => {
        const returned = u.principalPaise - u.outstandingPaise;
        return (
          <section key={u.number} className={cn(CARD, "flex flex-col gap-3")}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">{t("pub.upads")}</h2>
              <span className="truncate text-[11px] text-muted-foreground">{u.number}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Fig label={t("pub.outstanding")} value={money.short(u.outstandingPaise)} />
              <Fig label={t("pub.rateLabel")} value={`${u.monthlyRate}%`} sub={t("pub.perMo")} />
              <Fig label={t("pub.monthlyInterest")} value={money.short(Math.round((u.outstandingPaise * Number(u.monthlyRate)) / 100))} />
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#e9eeea]" aria-hidden>
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${u.principalPaise ? (returned / u.principalPaise) * 100 : 0}%` }} />
            </div>
            <div className="flex justify-between gap-3 text-xs text-muted-foreground">
              <span>{t("pub.taken", { date: formatDate(u.date) })}</span>
              <span>{t("pub.returned", { paid: money.short(returned), total: money.short(u.principalPaise) })}</span>
            </div>
          </section>
        );
      })}

      {/* asking for upad from here: waits for an admin to approve it */}
      {h.upadRequest?.allowed && (
        <LinkUpadRequest
          token={token}
          symbol={money.symbol}
          latest={
            h.upadRequest.latest && {
              status: h.upadRequest.latest.status,
              amount: money.fmt(h.upadRequest.latest.amountPaise),
              purpose: h.upadRequest.latest.purpose,
              when: formatDate(h.upadRequest.latest.decidedAt ?? h.upadRequest.latest.createdAt),
              reason: h.upadRequest.latest.reason,
              place: h.upadRequest.latest.queue
                ? [t("uq.place", { n: h.upadRequest.latest.queue.place, of: h.upadRequest.latest.queue.of }), h.upadRequest.latest.queue.readyNow ? t("uq.readyNow") : h.upadRequest.latest.queue.readyOn ? t("uq.readyOn", { date: formatDate(h.upadRequest.latest.queue.readyOn) }) : null].filter(Boolean).join(" · ")
                : null,
            }
          }
          labels={{
            title: t("pub.ur.title"),
            sub: t("pub.ur.sub"),
            ask: t("pub.ur.ask"),
            amount: t("pub.ur.amount"),
            purpose: t("pub.ur.purpose"),
            purposePh: t("pub.ur.purposePh"),
            send: t("pub.ur.send"),
            cancel: t("pub.ur.cancel"),
            back: t("pub.ur.back"),
            sent: t("pub.ur.sent"),
            pending: t("pub.ur.pending"),
            approved: t("pub.ur.approved"),
            rejected: t("pub.ur.rejected"),
            cancelled: t("pub.ur.cancelled"),
            takeBack: t("pub.ur.takeBack"),
            askAgain: t("pub.ur.askAgain"),
            badAmount: t("pub.ur.badAmount"),
          }}
        />
      )}

      {/* recent entries: money in green, money out red */}
      <section className={CARD}>
        <h2 className="mb-2 font-extrabold">{t("pub.recent")}</h2>
        {h.recent.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-2 py-4 text-center">
            <span className="flex size-[2.625rem] items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ReceiptText className="size-5" />
            </span>
            <p className="text-sm font-bold">{t("pub.noEntries")}</p>
            <p className="text-[13px] text-muted-foreground">{t("pub.noEntriesSub")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {h.recent.map((e, i) => {
              const inflow = e.amountPaise >= 0;
              return (
                <li key={i} className="flex items-center gap-3 py-3">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[11px]", inflow ? "bg-emerald-500/12 text-emerald-700" : "bg-[#fbecea] text-destructive")}>
                    {inflow ? <ArrowDownToLine className="size-[1.125rem]" /> : <ArrowUpFromLine className="size-[1.125rem]" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{kind(e.kind)}</span>
                    <span className="block text-xs text-muted-foreground">{formatDate(e.date)}</span>
                  </span>
                  <span className={cn("shrink-0 text-[0.9375rem] font-bold tabular-nums", inflow ? "text-[#0e6b4a]" : "text-destructive")}>
                    {inflow ? "+ " : "− "}
                    {money.fmt(Math.abs(e.amountPaise))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="flex flex-col items-center gap-1 pt-1 text-center text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <Lock className="size-3.5" /> {t("pub.readOnly")}
        </p>
        {call && (
          <p>
            {t("pub.ask", { phone: "" })}
            <a href={`tel:${call}`} className="font-semibold text-primary">
              {call}
            </a>
          </p>
        )}
        <p className="font-extrabold text-forest">MandalHisab</p>
      </footer>
    </main>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-1.5 text-xs">
      <span className="truncate text-muted-foreground">{label}</span>
      <span className="shrink-0 font-semibold tabular-nums">{value}</span>
    </p>
  );
}

function Fig({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-base font-bold tabular-nums">
        {value}
        {sub && <span className="text-[11px] font-normal text-muted-foreground"> {sub}</span>}
      </p>
    </div>
  );
}
