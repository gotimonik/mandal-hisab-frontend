"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, BookText, ChevronRight, Info, Target, Wallet, Star, Eye, EyeOff, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { SummaryBand } from "@/components/app/summary-band";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { IconChip, ProgressBar, SectionTitle } from "@/components/app/bits";
import { MoreMenu } from "@/components/app/more-menu";
import { ActionButton } from "@/components/app/action-button";
import { useLang, useT } from "@/i18n/client";
import { monthName, type T } from "@/i18n/core";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BudgetAlertsToggle, CategoryDialog, DefaultBadge, DefaultButton, OverallBudgetForm, WalletDialog } from "../manage-dialogs";
import { AddEntryTiles, EntryRow } from "../entry-dialog";
import { CategoryIcon, WALLET_TONE, WalletIcon } from "../icons";
import { MonthsChart } from "../charts";
import { BudgetBar, Card, monthsBack, thisMonthRange } from "../server-bits";
import { MandalSyncCard } from "../mandal-sync";
import { categoryName, upiAppName, walletName, type PCategory, type PWalletWithBalance } from "../types";
import { overview } from "../offline/model";
import { entryList, summary } from "../offline/local";
import { OfflineGate } from "../offline/personal-offline";
import { localMutate } from "../offline/store";
import { isJoined } from "../family-rules";
import { NudgeControl } from "../month-card";
import { WeeklyToggle } from "../week";
import { LocalPagination, useIdFromPath, useLocal } from "../offline/ui";

/** Not on this device (removed, or another book's): a short note instead of the page. */
function Gone({ back, label }: { back: string; label: string }) {
  const t = useT();
  return (
    <>
      <Link href={back} className="-mt-1 mb-1.5 inline-flex min-h-11 items-center gap-1 pr-3 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {label}
      </Link>
      <EmptyState title={t("phOff.msg.vNotFound")} />
    </>
  );
}

const pageOf = (sp: URLSearchParams) => Math.max(1, Number(sp.get("page")) || 1);

/* ------------------------------------------------------------------ wallets */

function WalletCard({ w, t }: { w: PWalletWithBalance; t: T }) {
  return (
    <Link href={`/personal/wallets/${w._id}`} className={cn("flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06] transition-[background-color,transform] hover:bg-muted/50 active:scale-[0.99]", w.isArchived && "opacity-70")}>
      <IconChip tone={WALLET_TONE[w.kind]} size="lg">
        <WalletIcon kind={w.kind} />
      </IconChip>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{walletName(t, w)}</span>
          {w.isDefault && <DefaultBadge label={t("ph.def.badge")} />}
        </span>
        <span className="block text-xs text-muted-foreground">
          {w.kind === "upi" && w.upiApp ? upiAppName(t, w.upiApp) : t(`ph.settings.kinds.${w.kind}`)} · {t("ph.entries", { n: w.entryCount })}
        </span>
      </span>
      <Money paise={w.balancePaise} colored={w.balancePaise < 0} className="text-base font-bold" />
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function WalletsPage() {
  return (
    <OfflineGate>
      <Wallets />
    </OfflineGate>
  );
}
function Wallets() {
  const t = useT();
  const { book, wallets } = useLocal();
  const active = wallets.filter((w) => !w.isArchived);
  const hidden = wallets.filter((w) => w.isArchived);
  const sync = book.mandalSync;
  return (
    <>
      <PageHeader title={t("ph.tabs.wallets")} description={t("ph.settings.walletsDesc")} actions={<WalletDialog />} />
      <SummaryBand tone="green" icon={<Wallet />} label={t("ph.walletPage.total")} value={<Money paise={wallets.reduce((a, w) => a + w.balancePaise, 0)} />} sub={t("ph.walletPage.count", { n: active.length })} />
      <p className="mb-3 flex items-start gap-2 rounded-2xl bg-sky-500/[0.07] p-3 text-xs text-muted-foreground ring-1 ring-sky-500/15">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <span>{t("ph.settings.walletsNote")}</span>
      </p>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {active.map((w) => (
          <WalletCard key={w._id} w={w} t={t} />
        ))}
      </div>
      <div className="mt-6">{sync && sync.available !== false && <MandalSyncCard sync={sync} wallets={wallets} />}</div>
      {hidden.length > 0 && (
        <section className="mt-6">
          <SectionTitle>{t("ph.walletPage.hiddenTitle")}</SectionTitle>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {hidden.map((w) => (
              <WalletCard key={w._id} w={w} t={t} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function WalletPage() {
  return (
    <OfflineGate>
      <WalletOne />
    </OfflineGate>
  );
}
function WalletOne() {
  const t = useT();
  const walletId = useIdFromPath("/personal/wallets/", "walletId");
  const sp = useSearchParams();
  const { book, entries, wallets, forms, today } = useLocal();
  const page = pageOf(sp);
  const w = wallets.find((x) => x._id === walletId);
  const month = useMemo(() => summary(book, entries, thisMonthRange(today).from, thisMonthRange(today).to, { walletId }), [book, entries, today, walletId]);
  const list = useMemo(() => entryList(book, entries, { walletId }, page, 30), [book, entries, walletId, page]);
  if (!w) return <Gone back="/personal/wallets" label={t("ph.tabs.wallets")} />;
  const name = walletName(t, w);
  return (
    <>
      <Link href="/personal/wallets" className="-mt-1 mb-1.5 inline-flex min-h-11 items-center gap-1 pr-3 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("ph.tabs.wallets")}
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <IconChip tone={WALLET_TONE[w.kind]} size="lg">
          <WalletIcon kind={w.kind} />
        </IconChip>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight">{name}</h1>
          <p className="text-sm text-muted-foreground">
            {w.kind === "upi" && w.upiApp ? upiAppName(t, w.upiApp) : t(`ph.settings.kinds.${w.kind}`)}
            {w.isArchived && ` · ${t("ph.settings.hidden")}`}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
          <WalletDialog wallet={w} label={t("ph.edit")} />
          <MoreMenu
            size="sm"
            items={[
                { key: "passbook", label: t("ph.passbook.title"), icon: <BookText />, href: `/personal/passbook?wallet=${w._id}` },
              !w.isArchived && { key: "default", label: w.isDefault ? t("ph.def.isDefault") : t("ph.def.make"), icon: <Star className={cn(w.isDefault && "fill-current")} />, action: <DefaultButton field="defaultWalletId" id={w._id} isDefault={!!w.isDefault} /> },
              {
                key: "hide",
                label: w.isArchived ? t("ph.settings.show") : t("ph.settings.hide"),
                icon: w.isArchived ? <Eye /> : <EyeOff />,
                action: (<ActionButton mutate={localMutate} path={`/me/personal/wallets/${w._id}`} method="PATCH" body={{ isArchived: !w.isArchived }} successMessage={t("ph.settings.saved")}>
            {w.isArchived ? t("ph.settings.show") : t("ph.settings.hide")}
          </ActionButton>),
              },
              {
                key: "remove",
                label: t("ph.settings.remove"),
                icon: <Trash2 />,
                destructive: true,
                action: (<ActionButton mutate={localMutate} path={`/me/personal/wallets/${w._id}`} method="DELETE" className="text-destructive" redirectTo="/personal/wallets" successMessage={t("ph.settings.removed")} confirm={{ title: t("ph.settings.removeWalletTitle"), description: t("ph.settings.removeDesc"), destructive: true, confirmLabel: t("ph.settings.remove") }}>
            {t("ph.settings.remove")}
          </ActionButton>),
              },
            ]}
          />
        </div>
      </div>

      <SummaryBand
        tone="green"
        label={t("ph.walletPage.balance")}
        value={<Money paise={w.balancePaise} />}
        sub={t("ph.walletPage.monthNote")}
        stats={[
          { label: t("ph.walletPage.startedWith"), value: <Money paise={w.openingBalancePaise} short /> },
          { label: t("ph.walletPage.inMonth"), value: <Money paise={month.totals.incomePaise} short /> },
          { label: t("ph.walletPage.outMonth"), value: <Money paise={month.totals.expensePaise} short /> },
        ]}
      />

      {!w.isArchived && <AddEntryTiles book={forms} compact defaults={{ walletId: w._id }} className="mb-4" />}

      <Card>
        <SectionTitle>{t("ph.walletPage.entries")}</SectionTitle>
        {list.items.length === 0 ? (
          <EmptyState title={t("ph.walletPage.none")} />
        ) : (
          <div className="-mx-2 flex flex-col">
            {list.items.map((e) => (
              <EntryRow key={e._id} entry={e} book={forms} showDate />
            ))}
          </div>
        )}
      </Card>
      <LocalPagination page={list.page} pageSize={list.pageSize} total={list.total} />
    </>
  );
}

/* ------------------------------------------------------------------ categories */

function CategoryTile({ c, total, t }: { c: PCategory; total: number; t: T }) {
  const budget = c.kind === "expense" ? c.monthlyBudgetPaise : null;
  const pct = budget ? (total / budget) * 100 : 0;
  return (
    <Link href={`/personal/categories/${c._id}`} className={cn("flex flex-col gap-2 rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06] transition-[background-color,transform] hover:bg-muted/50 active:scale-[0.98]", c.isArchived && "opacity-60")}>
      <span className="flex items-start justify-between gap-2">
        <IconChip tone={c.tone} size="lg">
          <CategoryIcon category={c} />
        </IconChip>
        <ChevronRight className="size-4 text-muted-foreground" />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold">{categoryName(t, c)}</span>
          {c.isDefault && <DefaultBadge label={t("ph.def.badge")} />}
        </span>
        <Money paise={total} className={cn("text-base font-bold", c.kind === "income" && total > 0 && "text-success")} />
      </span>
      {budget ? <ProgressBar value={pct} className="h-1.5" barClassName={pct > 100 ? "bg-destructive" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"} label={categoryName(t, c)} /> : null}
    </Link>
  );
}

export function CategoriesPage() {
  return (
    <OfflineGate>
      <Categories />
    </OfflineGate>
  );
}
function Categories() {
  const t = useT();
  const lang = useLang();
  const { book, entries, today } = useLocal();
  const month = useMemo(() => summary(book, entries, thisMonthRange(today).from, thisMonthRange(today).to), [book, entries, today]);
  const totals = new Map([...month.spending, ...month.income].filter((r) => r.category).map((r) => [r.category!._id, r.totalPaise]));
  const group = (kind: "expense" | "income") =>
    book.categories
      .filter((c) => c.kind === kind && !c.isArchived)
      .sort((a, b) => (totals.get(b._id) ?? 0) - (totals.get(a._id) ?? 0));
  const hidden = book.categories.filter((c) => c.isArchived);
  const grid = (rows: PCategory[]) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {rows.map((c) => (
        <CategoryTile key={c._id} c={c} total={totals.get(c._id) ?? 0} t={t} />
      ))}
    </div>
  );
  return (
    <>
      <PageHeader title={t("ph.tabs.categories")} description={t("ph.catPage.desc", { month: monthName(lang, today.slice(0, 7)) })} />
      <section className="mb-6">
        <SectionTitle action={<CategoryDialog kind="expense" />}>{t("ph.settings.spending")}</SectionTitle>
        {grid(group("expense"))}
      </section>
      <section className="mb-6">
        <SectionTitle action={<CategoryDialog kind="income" />}>{t("ph.settings.income")}</SectionTitle>
        {grid(group("income"))}
      </section>
      {hidden.length > 0 && (
        <section>
          <SectionTitle>{t("ph.catPage.hiddenTitle")}</SectionTitle>
          {grid(hidden)}
        </section>
      )}
    </>
  );
}

export function CategoryPage() {
  return (
    <OfflineGate>
      <CategoryOne />
    </OfflineGate>
  );
}
function CategoryOne() {
  const t = useT();
  const categoryId = useIdFromPath("/personal/categories/", "categoryId");
  const sp = useSearchParams();
  const { book, entries, forms, today } = useLocal();
  const page = pageOf(sp);
  const c = book.categories.find((x) => x._id === categoryId);
  const six = useMemo(() => summary(book, entries, monthsBack(today, 5), today, { categoryId }), [book, entries, today, categoryId]);
  const list = useMemo(() => entryList(book, entries, { categoryId }, page, 30), [book, entries, categoryId, page]);
  if (!c) return <Gone back="/personal/categories" label={t("ph.tabs.categories")} />;
  const thisMonth = six.months.find((m) => m.month === today.slice(0, 7));
  const monthTotal = c.kind === "expense" ? (thisMonth?.expensePaise ?? 0) : (thisMonth?.incomePaise ?? 0);
  const sixTotal = c.kind === "expense" ? six.totals.expensePaise : six.totals.incomePaise;
  return (
    <>
      <Link href="/personal/categories" className="-mt-1 mb-1.5 inline-flex min-h-11 items-center gap-1 pr-3 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("ph.tabs.categories")}
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <IconChip tone={c.tone} size="lg">
          <CategoryIcon category={c} />
        </IconChip>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight">{categoryName(t, c)}</h1>
          <p className="text-sm text-muted-foreground">
            {c.kind === "expense" ? t("ph.catPage.kindExpense") : t("ph.catPage.kindIncome")}
            {c.isArchived && ` · ${t("ph.settings.hidden")}`}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
          <CategoryDialog category={c} label={t("ph.edit")} />
          <MoreMenu
            size="sm"
            items={[
              !c.isArchived && { key: "default", label: c.isDefault ? t("ph.def.isDefault") : t("ph.def.make"), icon: <Star className={cn(c.isDefault && "fill-current")} />, action: <DefaultButton field={c.kind === "expense" ? "defaultExpenseCategoryId" : "defaultIncomeCategoryId"} id={c._id} isDefault={!!c.isDefault} /> },
              {
                key: "hide",
                label: c.isArchived ? t("ph.settings.show") : t("ph.settings.hide"),
                icon: c.isArchived ? <Eye /> : <EyeOff />,
                action: (<ActionButton mutate={localMutate} path={`/me/personal/categories/${c._id}`} method="PATCH" body={{ isArchived: !c.isArchived }} successMessage={t("ph.settings.saved")}>
            {c.isArchived ? t("ph.settings.show") : t("ph.settings.hide")}
          </ActionButton>),
              },
              {
                key: "remove",
                label: t("ph.settings.remove"),
                icon: <Trash2 />,
                destructive: true,
                action: (<ActionButton mutate={localMutate} path={`/me/personal/categories/${c._id}`} method="DELETE" className="text-destructive" redirectTo="/personal/categories" successMessage={t("ph.settings.removed")} confirm={{ title: t("ph.settings.removeCategoryTitle"), description: t("ph.settings.removeDesc"), destructive: true, confirmLabel: t("ph.settings.remove") }}>
            {t("ph.settings.remove")}
          </ActionButton>),
              },
            ]}
          />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <Card className="p-3.5 sm:p-4">
          <p className="text-xs text-muted-foreground">{t("ph.thisMonth")}</p>
          <Money paise={monthTotal} className="text-xl font-bold" />
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-xs text-muted-foreground">{t("ph.catPage.last6")}</p>
          <Money paise={sixTotal} className="text-xl font-bold" />
          <p className="text-[11px] text-muted-foreground">{t("ph.catPage.avg", { amount: formatINR(Math.round(sixTotal / 6)) })}</p>
        </Card>
      </div>

      {c.kind === "expense" && (
        <Card className="mb-4">
          {c.monthlyBudgetPaise ? (
            <BudgetBar label={t("ph.budget.title")} spent={monthTotal} budget={c.monthlyBudgetPaise} t={t} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{t("ph.catPage.noBudget")}</p>
              <CategoryDialog category={c} label={t("ph.budgetsPage.setOne")} />
            </div>
          )}
        </Card>
      )}

      {six.months.length > 0 && (
        <Card className="mb-4">
          <SectionTitle>{t("ph.catPage.last6")}</SectionTitle>
          <MonthsChart months={six.months} only={c.kind} />
        </Card>
      )}

      {!c.isArchived && <AddEntryTiles book={forms} compact only={[c.kind]} defaults={{ categoryId: c._id }} className="mb-4" />}

      <Card>
        <SectionTitle>{t("ph.catPage.entries")}</SectionTitle>
        {list.items.length === 0 ? (
          <EmptyState title={t("ph.catPage.none")} />
        ) : (
          <div className="-mx-2 flex flex-col">
            {list.items.map((e) => (
              <EntryRow key={e._id} entry={e} book={forms} showDate />
            ))}
          </div>
        )}
      </Card>
      <LocalPagination page={list.page} pageSize={list.pageSize} total={list.total} />
    </>
  );
}

/* ------------------------------------------------------------------ budgets */

export function BudgetsPage() {
  return (
    <OfflineGate>
      <Budgets />
    </OfflineGate>
  );
}
function Budgets() {
  const t = useT();
  const lang = useLang();
  const { book, entries, today } = useLocal();
  const o = useMemo(() => overview(book, entries, today), [book, entries, today]);
  const spent = new Map(o.spending.filter((r) => r.category).map((r) => [r.category!._id, r.totalPaise]));
  const cats = book.categories.filter((k) => k.kind === "expense" && !k.isArchived);
  const withBudget = cats.filter((k) => k.monthlyBudgetPaise);
  // a family book someone else owns: its budgets are only shown
  const joined = isJoined(book.family, book.user);
  const without = joined ? [] : cats.filter((k) => !k.monthlyBudgetPaise);
  return (
    <>
      <PageHeader title={t("ph.tabs.budgets")} description={t("ph.budgetsPage.desc", { month: monthName(lang, o.month) })} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card id="overall">
          <div className="mb-3 flex items-start gap-3">
            <IconChip tone="rose">
              <Target />
            </IconChip>
            <div className="min-w-0">
              <h2 className="font-semibold">{t("ph.settings.overall")}</h2>
              <p className="text-sm text-muted-foreground">{joined ? (o.overallBudget ? null : t("fam.noBudget")) : t("ph.settings.overallDesc")}</p>
            </div>
          </div>
          {o.overallBudget && (
            <div className="mb-4">
              <BudgetBar label={monthName(lang, o.month)} spent={o.overallBudget.spentPaise} budget={o.overallBudget.budgetPaise} t={t} />
            </div>
          )}
          <OverallBudgetForm key={book.settings.monthlyBudgetPaise ?? 0} budgetPaise={book.settings.monthlyBudgetPaise} lastPaise={o.monthTotals.previousExpensePaise} />
          <div className="mt-4">
            <BudgetAlertsToggle key={String(book.settings.budgetAlerts)} on={book.settings.budgetAlerts} />
          </div>
          {book.isMain && (
            <div className="mt-3">
              <NudgeControl time={book.settings.nudgeTime} />
              <WeeklyToggle on={!!book.settings.weekly} className="mt-3" />
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>{t("ph.budgetsPage.categoryBudgets")}</SectionTitle>
          {withBudget.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t(joined ? "fam.noBudget" : "ph.budgetsPage.noneYet")}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {withBudget.map((k) => (
                <li key={k._id} className="flex items-start gap-2">
                  <Link href={`/personal/categories/${k._id}`} className="min-w-0 flex-1 rounded-xl hover:bg-muted/40">
                    <BudgetBar
                      label={categoryName(t, k)}
                      icon={
                        <IconChip tone={k.tone} size="sm" className="size-7">
                          <CategoryIcon category={k} />
                        </IconChip>
                      }
                      spent={spent.get(k._id) ?? 0}
                      budget={k.monthlyBudgetPaise!}
                      t={t}
                    />
                  </Link>
                  <CategoryDialog category={k} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {without.length > 0 && (
        <section className="mt-6">
          <SectionTitle>{t("ph.budgetsPage.addFor")}</SectionTitle>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {without.map((k) => (
              <li key={k._id} className={cn("flex items-center gap-3 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06]")}>
                <IconChip tone={k.tone} size="sm">
                  <CategoryIcon category={k} />
                </IconChip>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{categoryName(t, k)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t("ph.thisMonth")}: <Money paise={spent.get(k._id) ?? 0} short />
                  </span>
                </span>
                <CategoryDialog category={k} label={t("ph.budgetsPage.setOne")} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
