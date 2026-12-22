import { CheckCircle2 } from "lucide-react";
import { api } from "@/lib/server/api";
import { can, getMoney, getOrg } from "@/lib/server/data";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { ActionButton } from "@/components/app/action-button";
import { TableWrap } from "@/components/app/table-wrap";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Share interest by hapta shares" };

interface Reshare {
  rows: { memberId: string; name: string; membershipNumber: string; shares: number; nowPaise: number; correctPaise: number; differencePaise: number; balancePaise: number; balanceAfterPaise: number }[];
  payments: number;
  closedPayments: number;
  movedPaise: number;
}

/**
 * Upad interest shared before it went by hapta shares: what each member was given, what they
 * should have, and one button to put it right.
 */
export default async function ResharePage({ params }: PageProps<"/org/[orgId]/fund-loans/reshare">) {
  const { orgId } = await params;
  const [org, d, money, { t }] = await Promise.all([getOrg(orgId), api<Reshare>(`/orgs/${orgId}/fund-loans/reshare`), getMoney(orgId), getT()]);
  const live = org.status === "active" && can(org, "org.settings.manage");
  const signed = (p: number) => (p > 0 ? `+${money.fmt(p)}` : p < 0 ? `−${money.fmt(-p)}` : "—");
  return (
    <div className="max-w-4xl">
      <PageHeader
        title={t("reshare.title")}
        description={t("reshare.desc")}
        actions={
          live && d.payments > 0 ? (
            <ActionButton
              path={`/orgs/${orgId}/fund-loans/reshare`}
              body={{ expectedMovedPaise: d.movedPaise }}
              variant="default"
              size="default"
              successMessage={t("reshare.done")}
              confirm={{ title: t("reshare.confirm"), description: t("reshare.confirmDesc", { amount: money.fmt(d.movedPaise) }), confirmLabel: t("reshare.button") }}
            >
              {t("reshare.button")}
            </ActionButton>
          ) : undefined
        }
      />
      {d.closedPayments > 0 && <p className="mb-3 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{t("reshare.closed", { n: d.closedPayments })}</p>}
      {d.payments === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title={t("reshare.none")} description={t("reshare.noneDesc")} />
      ) : (
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.member")}</TableHead>
                <TableHead className="text-right">{t("reshare.now")}</TableHead>
                <TableHead className="text-right">{t("reshare.correct")}</TableHead>
                <TableHead className="text-right">{t("reshare.diff")}</TableHead>
                <TableHead className="hidden text-right sm:table-cell">{t("reshare.after")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.rows.map((r) => (
                <TableRow key={r.memberId}>
                  <TableCell>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground">{t("reshare.shares", { n: r.shares })}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money.fmt(r.nowPaise)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money.fmt(r.correctPaise)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", r.differencePaise > 0 && "text-emerald-700", r.differencePaise < 0 && "text-destructive")}>{signed(r.differencePaise)}</TableCell>
                  <TableCell className={cn("hidden text-right tabular-nums sm:table-cell", r.balanceAfterPaise < 0 && "text-destructive")}>{money.fmt(r.balanceAfterPaise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
