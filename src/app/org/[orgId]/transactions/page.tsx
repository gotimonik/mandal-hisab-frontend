import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  BookText,
  HandCoins,
  Heart,
  Landmark,
  Lock,
  LogOut,
  Percent,
  Receipt,
  RotateCcw,
  Scale,
  UserPlus,
  Wallet,
} from "lucide-react";
import { api, qs } from "@/lib/server/api";
import { getAccounts, getOrg, can } from "@/lib/server/data";
import type { Paged, Txn } from "@/lib/types";
import { PageHeader } from "@/components/app/page-header";
import { FilterBar, FilterField } from "@/components/app/filter-bar";
import { NativeSelect } from "@/components/app/native-select";
import { Pagination } from "@/components/app/pagination";
import { StatusBadge } from "@/components/app/status-badge";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/empty-state";
import { TableWrap } from "@/components/app/table-wrap";
import { ActionButton } from "@/components/app/action-button";
import { EraseCheck, EraseSelection } from "@/features/transactions/erase";
import { IconChip } from "@/components/app/bits";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";

import { getT } from "@/i18n/server";
import { expenseCategoryName } from "@/i18n/labels";
import type { Key, T } from "@/i18n/core";

export const metadata = { title: "Transactions" };

/** Entries that can be deleted when made by mistake (the rest are made by the Mandal itself). */
const ERASABLE = new Set(["hapta_collection", "other_income", "donation", "expense", "expense_reimbursement", "withdrawal", "fund_loan_given", "fund_loan_payment", "loan_repayment", "transfer", "adjustment", "opening_balance", "reversal"]);

/** Every transaction type the backend posts: label, icon and colour. */
const TYPES: Record<string, { label: Key; tone: Tone; icon: React.ReactNode }> = {
  hapta_collection: { label: "txn.type.hapta_collection", tone: "emerald", icon: <ArrowDownToLine /> },
  fund_loan_given: { label: "txn.type.fund_loan_given", tone: "orange", icon: <HandCoins /> },
  fund_loan_payment: { label: "txn.type.fund_loan_payment", tone: "orange", icon: <HandCoins /> },
  withdrawal: { label: "txn.type.withdrawal", tone: "rose", icon: <ArrowUpFromLine /> },
  interest_credit: { label: "txn.type.interest_credit", tone: "pink", icon: <Percent /> },
  donation: { label: "txn.type.donation", tone: "emerald", icon: <Heart /> },
  other_income: { label: "txn.type.other_income", tone: "emerald", icon: <ArrowDownToLine /> },
  expense: { label: "txn.type.expense", tone: "pink", icon: <Receipt /> },
  expense_reimbursement: { label: "txn.type.expense_reimbursement", tone: "pink", icon: <Receipt /> },
  transfer: { label: "txn.type.transfer", tone: "slate", icon: <ArrowLeftRight /> },
  loan_disbursement: { label: "txn.type.loan_disbursement", tone: "violet", icon: <Landmark /> },
  loan_repayment: { label: "txn.type.loan_repayment", tone: "violet", icon: <Landmark /> },
  opening_balance: { label: "txn.type.opening_balance", tone: "slate", icon: <Wallet /> },
  member_opening: { label: "txn.type.member_opening", tone: "slate", icon: <Wallet /> },
  member_adjustment: { label: "txn.type.member_adjustment", tone: "slate", icon: <Scale /> },
  adjustment: { label: "txn.type.adjustment", tone: "slate", icon: <Scale /> },
  reversal: { label: "txn.type.reversal", tone: "rose", icon: <RotateCcw /> },
  closing_distribution: { label: "txn.type.closing_distribution", tone: "violet", icon: <Lock /> },
  member_joining: { label: "txn.type.member_joining", tone: "emerald", icon: <UserPlus /> },
  member_leaving: { label: "txn.type.member_leaving", tone: "rose", icon: <LogOut /> },
};
const typeOf = (t: string) => TYPES[t] ?? { label: t.replace(/_/g, " ") as Key, tone: "slate" as Tone, icon: <BookText /> };

/** Plain names for the Mandal's internal ledger accounts. */
const SYSTEM: Record<string, Key> = {
  "liability:member_funds": "txn.sys.memberFunds",
  "asset:fund_loans": "txn.sys.fundLoans",
  "asset:loans_receivable": "txn.sys.loansReceivable",
  "liability:reimbursements_payable": "txn.sys.reimbPayable",
  "equity:opening_balance": "txn.sys.openingBalance",
  "equity:adjustments": "txn.sys.adjustments",
  "equity:accumulated_surplus": "txn.sys.surplus",
  "equity:closing_distribution": "txn.sys.closingDist",
  "equity:member_joining": "txn.sys.joining",
  "equity:member_leaving": "txn.sys.leaving",
  "income:hapta": "txn.sys.incHapta",
  "income:donation": "txn.sys.incDonation",
  "income:interest": "txn.sys.incInterest",
  "income:penalty": "txn.sys.incPenalty",
  "income:membership_fee": "txn.sys.incFee",
  "income:event": "txn.sys.incEvent",
  "income:other": "txn.sys.incOther",
  "expense:member_interest": "txn.sys.memberInterest",
};

type Group = { side: "Dr" | "Cr"; key: string; total: number; count: number };

/** Lines on the same account and side are added together (a 30-member hapta collection is one line, ×30). */
function groupLines(lines: Txn["lines"]): Group[] {
  const map = new Map<string, Group>();
  for (const l of lines) {
    const side = l.debitPaise ? "Dr" : "Cr";
    const k = `${side}|${l.accountKey}`;
    const g = map.get(k) ?? { side, key: l.accountKey, total: 0, count: 0 };
    g.total += l.debitPaise || l.creditPaise;
    g.count += 1;
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => (a.side === b.side ? 0 : a.side === "Dr" ? -1 : 1));
}

function Entries({ t, names, className, tr }: { t: Txn; names: Record<string, string>; className?: string; tr: T }) {
  const groups = groupLines(t.lines);
  const name = (k: string) => names[k] ?? k;
  return (
    <div className={cn("text-xs", className)}>
      <dl className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-2 gap-y-0.5">
        {groups.map((g) => (
          <div key={`${g.side}${g.key}`} className="contents">
            <dt className={cn("font-semibold", g.side === "Dr" ? "text-emerald-700 dark:text-emerald-400" : "pl-3 text-sky-700 dark:text-sky-400")}>{g.side === "Dr" ? tr("txn.dr") : tr("txn.cr")}</dt>
            <dd className="min-w-0 truncate">
              {name(g.key)}
              {g.count > 1 && <span className="ml-1 rounded bg-muted px-1 text-[10px] text-muted-foreground tabular-nums">×{g.count}</span>}
            </dd>
            <dd className="text-right">
              <Money paise={g.total} />
            </dd>
          </div>
        ))}
      </dl>
      {groups.length < t.lines.length && (
        <details className="mt-1">
          <summary className="cursor-pointer text-[11px] font-medium text-primary">{tr("txn.showAll", { n: t.lines.length })}</summary>
          <div className="mt-1 max-h-56 overflow-y-auto rounded-lg bg-muted/50 p-2">
            {t.lines.map((l, i) => (
              <div key={i} className="flex justify-between gap-3">
                <span className={l.creditPaise ? "pl-3" : ""}>
                  {l.debitPaise ? tr("txn.dr") : tr("txn.cr")} {name(l.accountKey)}
                </span>
                <Money paise={l.debitPaise || l.creditPaise} />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export default async function TransactionsPage({ params, searchParams }: PageProps<"/org/[orgId]/transactions">) {
  const { orgId } = await params;
  const { t: tr } = await getT();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const f = { type: str("type"), accountId: str("accountId"), from: str("from"), to: str("to"), memberId: /^[a-f0-9]{24}$/.test(str("memberId")) ? str("memberId") : "" };
  const page = Number(sp.page ?? 1) || 1;
  const [org, data, accounts, only] = await Promise.all([
    getOrg(orgId),
    api<Paged<Txn>>(`/orgs/${orgId}/transactions${qs({ ...f, page })}`),
    getAccounts(orgId),
    // one member's entries (opened from their page)
    f.memberId ? api<{ member: { name: string; membershipNumber: string } }>(`/orgs/${orgId}/members/${f.memberId}`).catch(() => null) : null,
  ]);
  const names: Record<string, string> = Object.fromEntries(Object.entries(SYSTEM).map(([k, v]) => [k, tr(v)]));
  for (const a of accounts) names[`fa:${a._id}`] = a.name;
  for (const c of org.settings.expenseCategories) names[`expense:${c.key}`] = tr("txn.expenseX", { name: expenseCategoryName(tr, c) });
  const canAdjust = can(org, "transactions.adjust") && org.status === "active";
  const erasable = (t: Txn) => canAdjust && ERASABLE.has(t.type);
  const reversible = (t: Txn) => canAdjust && !t.reversedBy && ["transfer", "adjustment", "opening_balance"].includes(t.type);
  const reverse = (t: Txn) => (
    <ActionButton path={`/orgs/${orgId}/transactions/${t._id}/reverse`} size="xs" variant="ghost" successMessage={tr("txn.posted")} confirm={{ title: tr("txn.reverseQ", { number: t.number }), description: tr("txn.reverseD"), reason: "required", destructive: true, confirmLabel: tr("ap.reverse") }}>
      <RotateCcw /> {tr("ap.reverse")}
    </ActionButton>
  );
  const typePill = (t: Txn) => {
    const ty = typeOf(t.type);
    return <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{tr(ty.label)}</span>;
  };

  return (
    <>
      <PageHeader title={tr("txn.title")} description={tr("txn.desc")} />
      {f.memberId && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-sky-500/10 px-3 py-2 text-sm">
          {tr("txn.onlyMember", { name: only ? `${only.member.name} (${only.member.membershipNumber})` : "—" })}
          <Link href={`/org/${orgId}/transactions`} className="font-semibold text-primary hover:underline">
            {tr("txn.onlyShowAll")}
          </Link>
        </p>
      )}
      <FilterBar resetHref={`/org/${orgId}/transactions`}>
        {f.memberId && <input type="hidden" name="memberId" value={f.memberId} />}
        <FilterField label={tr("ap.type")}>
          <NativeSelect name="type" defaultValue={f.type}>
            <option value="">{tr("ap.all")}</option>
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v.label)}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField label={tr("ap.account")}>
          <NativeSelect name="accountId" defaultValue={f.accountId}>
            <option value="">{tr("ap.all")}</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField label={tr("ap.from")}>
          <Input type="date" name="from" defaultValue={f.from} />
        </FilterField>
        <FilterField label={tr("ap.to")}>
          <Input type="date" name="to" defaultValue={f.to} />
        </FilterField>
      </FilterBar>

      {data.items.length === 0 ? (
        <EmptyState icon={<BookText />} title={tr("txn.none")} description={tr("txn.noneD")} />
      ) : (
        <EraseSelection>
          {canAdjust && <p className="mb-2 text-xs text-muted-foreground">{tr("er.hint")}</p>}
          {/* phones: cards */}
          <ul className="flex flex-col gap-2 md:hidden" aria-label={tr("txn.title")}>
            {data.items.map((t) => {
              const ty = typeOf(t.type);
              return (
                <li key={t._id} className={cn("rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]", t.reversedBy && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    {erasable(t) && (
                      <span className="pt-1.5">
                        <EraseCheck id={t._id} label={tr("er.pick", { number: t.number })} />
                      </span>
                    )}
                    <IconChip tone={ty.tone} size="sm">
                      {ty.icon}
                    </IconChip>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-snug">{t.description}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {formatDate(t.date)} · <span className="font-mono">{t.number}</span>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {typePill(t)}
                        {t.reversedBy && <StatusBadge status="reversed" />}
                      </div>
                      {t.reason && <p className="mt-1 text-xs text-muted-foreground">{t.reason}</p>}
                    </div>
                    <Money paise={t.amountPaise} className="shrink-0 text-sm font-bold" />
                  </div>
                  <Entries t={t} names={names} tr={tr} className="mt-2.5 rounded-xl bg-muted/40 p-2.5" />
                  {reversible(t) && <div className="mt-1.5 flex justify-end">{reverse(t)}</div>}
                </li>
              );
            })}
          </ul>

          {/* wider screens: table */}
          <div className="hidden md:block">
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canAdjust && <TableHead className="w-8" />}
                    <TableHead>{tr("txn.dateNo")}</TableHead>
                    <TableHead>{tr("ap.description")}</TableHead>
                    <TableHead className="min-w-72">{tr("txn.entries")}</TableHead>
                    <TableHead className="text-right">{tr("ap.amount")}</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((t) => {
                    const ty = typeOf(t.type);
                    return (
                      <TableRow key={t._id} className={cn("align-top", t.reversedBy && "text-muted-foreground")}>
                        {canAdjust && <TableCell className="pt-3">{erasable(t) && <EraseCheck id={t._id} label={tr("er.pick", { number: t.number })} />}</TableCell>}
                        <TableCell className="whitespace-nowrap">
                          {formatDate(t.date)}
                          <div className="font-mono text-xs text-muted-foreground">{t.number}</div>
                        </TableCell>
                        <TableCell className="min-w-64 whitespace-normal">
                          <div className="flex items-start gap-2.5">
                            <IconChip tone={ty.tone} size="sm">
                              {ty.icon}
                            </IconChip>
                            <div className="min-w-0">
                              <div className="leading-snug">{t.description}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {typePill(t)}
                                {t.reversedBy && <StatusBadge status="reversed" />}
                              </div>
                              {t.reason && <div className="mt-1 text-xs text-muted-foreground">{t.reason}</div>}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <Entries t={t} names={names} tr={tr} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Money paise={t.amountPaise} className="font-semibold" />
                        </TableCell>
                        <TableCell className="text-right">{reversible(t) && reverse(t)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableWrap>
          </div>
        </EraseSelection>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} baseHref={`/org/${orgId}/transactions`} params={f} />
    </>
  );
}
