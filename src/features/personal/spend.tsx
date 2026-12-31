"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarDays, Check, ChevronRight, HandCoins, House, Landmark, Loader2, ReceiptText, TriangleAlert, Wallet } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/app/money";
import { SectionTitle } from "@/components/app/bits";
import { NativeSelect } from "@/components/app/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { formatDate, formatINR, paiseToRupeeInput } from "@/lib/format";
import { rupeesOrZero } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { walletName, type PWalletWithBalance } from "./types";
import { Card } from "./server-bits";
import { openingFor, spendPlan, type Kept, type SpendPlan } from "./offline/spend-plan";
import { rupeesToPaise } from "./offline/model";
import { OfflineGate } from "./offline/personal-offline";
import { localMutate } from "./offline/store";
import { useLocal } from "./offline/ui";

/** Whole rupees, never "-₹0". */
const rs = (p: number) => formatINR(Math.round(p / 100) * 100, { decimals: false });

/**
 * "You can spend today", explained: the money there is, what is kept aside and for what, and how
 * the rest is shared until the salary. Everything is worked out on the phone (offline/spend-plan).
 */
export function SpendPage() {
  return (
    <OfflineGate>
      <Spend />
    </OfflineGate>
  );
}

function Spend() {
  const t = useT();
  const { book, entries, wallets, today } = useLocal();
  const plan = spendPlan(book, entries, today);
  const live = wallets.filter((w) => !w.isArchived && !w.goal);
  return (
    <>
      <PageHeader title={t("safe.title")} description={t("safe.desc")} />
      {book.family ? (
        <Card>
          <p className="text-[0.9375rem]">{t("safe.notFamily")}</p>
        </Card>
      ) : !plan ? (
        <SpendSetup />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="bg-hero rounded-3xl p-5">
            <SpendNumber plan={plan} />
          </section>
          <Alerts plan={plan} />
          <Sums plan={plan} />
          <BalanceCheck wallets={live} bookId={book.bookId} />
          <Card>
            <label htmlFor="salary-day" className="block text-[1.0625rem] font-extrabold">
              {t("safe.when")}
            </label>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">{t("safe.whenHint")}</p>
            <SalaryDay value={book.settings.salaryDay ?? null} />
          </Card>
        </div>
      )}
    </>
  );
}

/** The number itself, on the dark card (home and this page). */
export function SpendNumber({ plan }: { plan: SpendPlan }) {
  const t = useT();
  const over = plan.leftPaise < 0;
  const none = plan.allowancePaise === 0;
  return (
    <>
      <p className="text-[0.9375rem] text-white/80">{t(over && !none ? "safe.over" : "safe.title")}</p>
      <Money paise={over ? (none ? 0 : -plan.leftPaise) : plan.leftPaise} short className="block text-[2.5rem] leading-tight font-extrabold" />
      <p className="mt-1 text-sm text-white/80">
        {none && plan.havePaise <= 0 && plan.keptPaise === 0
          ? t("safe.noMoney")
          : none
          ? t("safe.nothing", { date: formatDate(plan.until) })
          : over
            ? t("safe.tomorrow", { amount: rs(plan.tomorrowPaise) })
            : t("safe.until", { date: formatDate(plan.until), n: plan.days })}
      </p>
    </>
  );
}

/** What needs doing: a payment the money won't reach, a salary not noted. */
export function Alerts({ plan, className }: { plan: SpendPlan; className?: string }) {
  const t = useT();
  if (!plan.short && !plan.salaryMissing) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {plan.short && (
        <div role="status" className="flex items-start gap-3 rounded-[20px] bg-destructive/8 p-4 ring-1 ring-destructive/20">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div className="min-w-0">
            <p className="font-bold text-destructive">{t("safe.shortFor", { amount: rs(plan.short.paise), title: plan.short.title })}</p>
            <p className="text-sm text-muted-foreground">{t("safe.shortBody", { date: formatDate(plan.short.date) })}</p>
          </div>
        </div>
      )}
      {plan.salaryMissing && (
        <Link href="/personal?add=income" className="flex min-h-14 items-center gap-3 rounded-[20px] bg-card px-4 py-3 ring-1 ring-border active:bg-muted">
          <HandCoins className="size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold">{t("safe.salaryAsk")}</span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
        </Link>
      )}
    </div>
  );
}

const KIND_ICON: Record<Kept["kind"], typeof House> = { bill: ReceiptText, hapta: HandCoins, upad: HandCoins, household: House, udhar: HandCoins, loan: Landmark };

function Sums({ plan }: { plan: SpendPlan }) {
  const t = useT();
  const line = "flex items-baseline justify-between gap-3 text-[0.9375rem]";
  return (
    <Card>
      <SectionTitle>{t("safe.how")}</SectionTitle>
      <div className="flex flex-col gap-3">
        <p className={line}>
          <span>{t("safe.have")}</span>
          <Money paise={plan.havePaise} short className="font-bold" />
        </p>
        <div>
          <p className={line}>
            <span>{t("safe.kept")}</span>
            <b>{plan.keptPaise + plan.goalsPaise > 0 && "−"}{rs(plan.keptPaise + plan.goalsPaise)}</b>
          </p>
          {plan.kept.length + plan.goals.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-2 rounded-2xl bg-muted/50 p-3 text-sm">
              {plan.kept.map((k, i) => {
                const Icon = KIND_ICON[k.kind];
                return (
                  <li key={i} className="flex items-center gap-2.5">
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{k.kind === "hapta" || k.kind === "upad" || k.kind === "loan" ? `${k.title} · ${t(`safe.${k.kind}`)}` : k.title}</span>
                      <span className={cn("block text-[13px]", k.late ? "text-destructive" : "text-muted-foreground")}>{k.late ? t("safe.late") : formatDate(k.date)}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{rs(k.paise)}</span>
                  </li>
                );
              })}
              {plan.goals.map((g) => (
                <li key={g.name} className="flex items-center gap-2.5">
                  <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{g.name}</span>
                    <span className="block text-[13px] text-muted-foreground">{t("safe.goal")}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{rs(g.paise)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{t("safe.keptNone")}</p>
          )}
          {plan.unknown.length > 0 && <p className="mt-2 text-sm text-warning-ink">{t("safe.unknown", { names: plan.unknown.join(", ") })}</p>}
          <Link href="/personal/reminders" className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">
            {t("safe.addBill")} <ChevronRight className="size-4" />
          </Link>
        </div>
        <p className={cn(line, "border-t border-border pt-3")}>
          <span>{t("safe.left")}</span>
          <Money paise={plan.freePaise} short className="font-bold" />
        </p>
        <p className={line}>
          <span>{t("safe.perDay", { n: plan.days })}</span>
          <b className="tabular-nums">{rs(plan.allowancePaise)}</b>
        </p>
        <p className={line}>
          <span>{t("pday.spentToday")}</span>
          <b className="tabular-nums">{rs(plan.spentPaise)}</b>
        </p>
        <p className="text-[13px] text-muted-foreground">{t("safe.guide")}</p>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ the salary's day */

function useSaveDay() {
  const t = useT();
  const [pending, start] = useTransition();
  const save = (salaryDay: number | null) =>
    start(async () => {
      const r = await localMutate({ path: "/me/personal/settings", method: "PATCH", body: { salaryDay } });
      if (!r.ok) return void toast.error(r.error);
      toast.success(t(salaryDay === null ? "safe.offToast" : "safe.saved"));
    });
  return { save, pending };
}

/** Saved as soon as a day is chosen. */
function SalaryDay({ value }: { value: number | null }) {
  const t = useT();
  const { save, pending } = useSaveDay();
  return (
    <NativeSelect id="salary-day" value={value === null ? "" : String(value)} disabled={pending} onChange={(e) => save(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">{t(value === null ? "safe.choose" : "safe.off")}</option>
      <option value="0">{t("safe.anyTime")}</option>
      {Array.from({ length: 31 }, (_, i) => (
        <option key={i + 1} value={i + 1}>
          {t("safe.dayN", { n: i + 1 })}
        </option>
      ))}
    </NativeSelect>
  );
}

/** Not set up yet: one question. */
export function SpendSetup({ compact = false }: { compact?: boolean }) {
  const t = useT();
  return (
    <section className={cn("rounded-[20px] bg-card p-4 ring-1 ring-border", compact && "mb-3")}>
      <h2 className="text-[1.0625rem] font-extrabold">{t("safe.setTitle")}</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">{t("safe.setDesc")}</p>
      <label htmlFor="salary-day" className="mb-1.5 block text-sm font-semibold">
        {t("safe.when")}
      </label>
      <SalaryDay value={null} />
    </section>
  );
}

/* ------------------------------------------------------------------ is the balance still right? */

const EVERY = 14 * 86_400_000;
const keyFor = (bookId: string) => `mh-balance-ok:${bookId}`;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
/** When the balances were last checked on this phone (0: never, or nowhere to remember it). */
function checkedAt(bookId: string) {
  try {
    return Number(localStorage.getItem(keyFor(bookId))) || 0;
  } catch {
    return 0;
  }
}
function markChecked(bookId: string) {
  try {
    localStorage.setItem(keyFor(bookId), String(Date.now()));
  } catch {
    /* it asks again next time */
  }
  listeners.forEach((f) => f());
}

/** Home page: every two weeks, "Is your cash still ₹3,490?" — yes, or correct it (always, when it shows below zero). */
export function CashAsk({ wallets, bookId }: { wallets: PWalletWithBalance[]; bookId: string }) {
  const t = useT();
  const due = useSyncExternalStore(
    subscribe,
    () => Date.now() - checkedAt(bookId) > EVERY,
    () => false,
  );
  const cash = wallets.find((w) => w.kind === "cash" && !w.isArchived && !w.goal && w.entryCount > 0);
  // cash can't be below zero: something wasn't noted, so ask whenever it is
  const below = !!cash && cash.balancePaise < 0;
  if (!cash || (!due && !below)) return null;
  return (
    <section className="mb-3 rounded-[20px] bg-card p-4 ring-1 ring-border">
      <p className="text-[0.9375rem] font-semibold">{t(below ? "safe.belowAsk" : "safe.stillAsk", { name: walletName(t, cash), amount: rs(cash.balancePaise) })}</p>
      <div className={cn("mt-3 grid gap-2", !below && "grid-cols-2")}>
        {!below && (
          <Button variant="outline" size="lg" onClick={() => markChecked(bookId)}>
            <Check /> {t("safe.yes")}
          </Button>
        )}
        <Link href="/personal/spend#balances" className={buttonVariants({ size: "lg" })}>
          {t("safe.fix")}
        </Link>
      </div>
    </section>
  );
}

function BalanceCheck({ wallets, bookId }: { wallets: PWalletWithBalance[]; bookId: string }) {
  const t = useT();
  return (
    <Card id="balances">
      <SectionTitle>{t("safe.checkTitle")}</SectionTitle>
      <p className="mb-3 text-sm text-muted-foreground">{t("safe.checkDesc")}</p>
      <ul className="divide-y divide-border">
        {wallets.map((w) => (
          <li key={w._id} className="py-2">
            <WalletFix key={w.balancePaise} w={w} bookId={bookId} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function WalletFix({ w, bookId }: { w: PWalletWithBalance; bookId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(w.balancePaise > 0 ? paiseToRupeeInput(w.balancePaise) : "");
  const [pending, start] = useTransition();
  const name = walletName(t, w);
  return (
    <>
      <div className="flex min-h-12 items-center gap-3">
        <Wallet className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
        <Money paise={w.balancePaise} short className="font-bold" />
        <Button variant="outline" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          {t("safe.fix")}
        </Button>
      </div>
      {open && (
        <form
          noValidate
          className="mt-2 mb-1 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = rupeesOrZero.safeParse(value);
            if (!value.trim() || !v.success) return void toast.error(t("safe.vAmount"));
            const actual = rupeesToPaise(v.data);
            start(async () => {
              const r = await localMutate({ path: `/me/personal/wallets/${w._id}`, method: "PATCH", body: { openingPaise: openingFor(w, actual) } });
              if (!r.ok) return void toast.error(r.error);
              markChecked(bookId);
              toast.success(t("safe.fixed", { name, amount: rs(actual) }));
              setOpen(false);
            });
          }}
        >
          <label htmlFor={`fix-${w._id}`} className="text-sm font-medium">
            {t("safe.really", { name })}
          </label>
          <div className="flex gap-2">
            <Input id={`fix-${w._id}`} inputMode="decimal" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" className="min-w-0 flex-1" />
            <Button type="submit" size="lg" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} {t("safe.save")}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
