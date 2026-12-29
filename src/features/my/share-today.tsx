import type { MoneyFmt } from "@/lib/currency";
import type { T } from "@/i18n/core";

/** the member's own line of the hisab sheet (GET /orgs/:orgId/me/share) */
export interface MyShare {
  totalPaise: number;
  members: number;
  byShares: boolean;
  eachPaise: number;
  shares: number;
  sharePaise: number;
  upadPaise: number;
  interestDuePaise: number;
  haptaDuePaise: number;
  netPaise: number;
}

/** What the member would get if the Mandal were shared out today, less what they owe. */
export function ShareToday({ share, t, money }: { share: MyShare; t: T; money: MoneyFmt }) {
  const less = (
    [
      [t("my.shareLessUpad"), share.upadPaise],
      [t("my.shareLessInterest"), share.interestDuePaise],
      [t("my.shareLessHapta"), share.haptaDuePaise],
    ] as const
  ).filter(([, v]) => v > 0);
  return (
    <section aria-label={t("my.shareTitle")} className="mb-5 flex flex-col overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06] sm:flex-row">
      <div className="bg-hero-green flex shrink-0 flex-col justify-center gap-0.5 px-4 py-4 sm:w-64 sm:px-5">
        <p className="text-sm text-white/85">{t("my.shareTitle")}</p>
        <p className="text-3xl leading-tight font-extrabold tabular-nums">{money.short(share.sharePaise)}</p>
        <p className="text-xs text-white/85">{share.byShares ? t("my.shareCalc", { n: share.shares, each: money.short(share.eachPaise) }) : t("my.shareCalcOne", { total: money.short(share.totalPaise), members: share.members })}</p>
      </div>
      <div className="min-w-0 flex-1 px-4 py-3 sm:px-5">
        {less.length > 0 && (
          <ul className="divide-y text-sm">
            {less.map(([k, v]) => (
              <li key={k} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-semibold shrink-0 whitespace-nowrap text-destructive tabular-nums">− {money.short(v)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 py-1.5 font-bold">
              <span>{t("my.shareNet")}</span>
              <span className={share.netPaise < 0 ? "shrink-0 whitespace-nowrap text-destructive tabular-nums" : "shrink-0 whitespace-nowrap text-success tabular-nums"}>{money.short(share.netPaise)}</span>
            </li>
          </ul>
        )}
        <p className="mt-1 text-xs text-muted-foreground">{t("my.shareNote")}</p>
      </div>
    </section>
  );
}
