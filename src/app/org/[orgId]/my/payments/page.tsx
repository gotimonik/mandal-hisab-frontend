import Link from "next/link";
import { ArrowUpFromLine, ChevronRight, Clock, ReceiptText } from "lucide-react";
import { api, qs } from "@/lib/server/api";
import { getMoney, getOrg } from "@/lib/server/data";
import type { Paged, Payment, Receipt, Withdrawal } from "@/lib/types";
import { IconChip } from "@/components/app/bits";
import { EmptyState } from "@/components/app/empty-state";
import { Pagination } from "@/components/app/pagination";
import { StatusBadge } from "@/components/app/status-badge";
import { getMyMember, MyFrame, NotLinked, Rows } from "@/features/my/frame";
import { PaymentRequestDialog } from "@/features/my/payment-request";
import { METHOD_LABEL, formatDate, label } from "@/lib/format";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n/core";
import { cn } from "@/lib/utils";

export const metadata = { title: "My payments" };

const SHOW = ["receipts", "reported", "withdrawals"] as const;
type Show = (typeof SHOW)[number];
const PAGE_SIZE = 20;

/** What I paid (receipts), what I reported and is waiting, and what I took back out of my savings. */
export default async function MyPaymentsPage({ params, searchParams }: PageProps<"/org/[orgId]/my/payments">) {
  const { orgId } = await params;
  const sp = await searchParams;
  const show: Show = (SHOW as readonly string[]).includes(String(sp.show)) ? (sp.show as Show) : "receipts";
  const page = Math.max(1, Number(sp.page) || 1);
  const me = await getMyMember(orgId);
  if (!me.linked) return <NotLinked />;
  const base = `/orgs/${orgId}/me`;
  const q = qs({ page, pageSize: PAGE_SIZE });
  const [org, money, { t }, receipts, payments, withdrawals] = await Promise.all([
    getOrg(orgId),
    getMoney(orgId),
    getT(),
    show === "receipts" ? api<Paged<Receipt>>(`${base}/receipts${q}`) : null,
    show === "reported" ? api<Paged<Payment>>(`${base}/payments${q}`) : null,
    show === "withdrawals" ? api<Paged<Withdrawal>>(`${base}/withdrawals${q}`) : null,
  ]);
  const method = (m: string) => (m in METHOD_LABEL ? t(`pay.method.${m}` as Key) : label(METHOD_LABEL, m));
  const words: Record<Show, string> = { receipts: t("mine.receipts"), reported: t("mine.reported"), withdrawals: t("mine.withdrawals") };
  const list = receipts ?? payments ?? withdrawals;
  const row = "flex min-h-15 items-center gap-3 px-3.5 py-2.5";
  return (
    <MyFrame orgId={orgId} tab="payments" title={t("mine.tPayments")} actions={org.status === "active" ? <PaymentRequestDialog methods={org.settings.paymentMethods} /> : undefined}>
      <nav aria-label={t("mine.tPayments")} className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {SHOW.map((k) => (
          <Link key={k} href={`/org/${orgId}/my/payments?show=${k}`} aria-current={k === show ? "page" : undefined} className={cn("flex min-h-10 items-center justify-center rounded-lg px-1.5 text-center text-[13px] leading-tight font-semibold", k === show ? "bg-card shadow-sm" : "text-muted-foreground")}>
            {words[k]}
          </Link>
        ))}
      </nav>
      {list!.items.length === 0 && <EmptyState title={show === "receipts" ? t("my.noReceipts") : show === "reported" ? t("mine.noReported") : t("my.noWithdrawals")} />}
      {receipts && receipts.items.length > 0 && (
        <Rows label={words.receipts}>
          {receipts.items.map((r) => (
            <li key={r._id}>
              <Link href={`/org/${orgId}/receipts/${r._id}`} className={cn(row, "active:bg-muted")}>
                <IconChip tone="emerald" size="sm">
                  <ReceiptText />
                </IconChip>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold">{r.lines.map((l) => l.description).join(", ") || r.receiptNumber}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatDate(r.date)} · {method(r.method)} · {r.receiptNumber}
                  </span>
                </span>
                <span className="text-right">
                  <b className={cn("block tabular-nums", r.status === "cancelled" && "text-muted-foreground line-through")}>{money.short(r.amountPaise)}</b>
                  {r.status === "cancelled" && <StatusBadge status="cancelled" />}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </Rows>
      )}
      {payments && payments.items.length > 0 && (
        <Rows label={words.reported}>
          {payments.items.map((p) => (
            <li key={p._id} className={row}>
              <IconChip tone={p.status === "pending" ? "amber" : p.status === "verified" ? "emerald" : "rose"} size="sm">
                <Clock />
              </IconChip>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{formatDate(p.date)}</span>
                <span className="block text-xs text-muted-foreground">{[method(p.method), p.reference, p.notes].filter(Boolean).join(" · ")}</span>
                {(p.rejectedReason || p.reversalReason) && <span className="block text-xs text-destructive">{p.rejectedReason ?? p.reversalReason}</span>}
              </span>
              <span className="text-right">
                <b className="block tabular-nums">{money.short(p.amountPaise)}</b>
                <StatusBadge status={p.status} />
              </span>
            </li>
          ))}
        </Rows>
      )}
      {withdrawals && withdrawals.items.length > 0 && (
        <Rows label={words.withdrawals}>
          {withdrawals.items.map((w) => (
            <li key={w._id}>
              <Link href={`/org/${orgId}/withdrawals/${w._id}`} className={cn(row, "active:bg-muted")}>
                <IconChip tone="rose" size="sm">
                  <ArrowUpFromLine />
                </IconChip>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{formatDate(w.date)}</span>
                  <span className="block text-xs text-muted-foreground">{[w.number, w.note].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="text-right">
                  <b className="block tabular-nums">{money.short(w.amountPaise)}</b>
                  {w.status === "reversed" && <StatusBadge status="reversed" />}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </Rows>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={list!.total} baseHref={`/org/${orgId}/my/payments`} params={{ show }} />
    </MyFrame>
  );
}
