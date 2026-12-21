"use client";

import { useMemo, useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PencilLine } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { AmountInput, FormNote, SubmitButton } from "@/components/app/form-bits";
import { apiMutate } from "@/lib/api-client";
import { rupees } from "@/lib/schemas";
import { useMoney } from "@/components/app/currency";
import { useT } from "@/i18n/client";

interface Props {
  loanId: string;
  number: string;
  principalPaise: number;
  outstandingPaise: number;
  monthlyRate: string;
  /** months of interest already paid (in full or in part): these stay as they are */
  paidMonths: number;
}

const RATE = /^\d{1,3}(\.\d{1,4})?$/;

/** Correct a running upad entered with the wrong amount or interest rate. */
function Form({ loanId, principalPaise, outstandingPaise, monthlyRate, paidMonths }: Props) {
  const money = useMoney();
  const t = useT();
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const [amount, setAmount] = useState(String(principalPaise / 100));
  const [rate, setRate] = useState(monthlyRate);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const returnedPaise = principalPaise - outstandingPaise;
  const amountPaise = useMemo(() => {
    const p = rupees.safeParse(amount);
    return p.success ? Math.round(Number(p.data) * 100) : null;
  }, [amount]);
  const rateOk = RATE.test(rate.trim()) && Number(rate) > 0;
  const amountChanged = amountPaise !== null && amountPaise !== principalPaise;
  const rateChanged = rateOk && Number(rate) !== Number(monthlyRate);
  const diff = amountPaise !== null ? amountPaise - principalPaise : 0;
  const newOutstanding = outstandingPaise + diff;
  const nextInterest = rateOk && amountPaise !== null ? Math.round((newOutstanding * Number(rate)) / 100) : 0;

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (amountPaise === null) return setError(t("upd.editAmountBad"));
        if (!rateOk) return setError(t("upad.vRate"));
        if (!amountChanged && !rateChanged) return setError(t("upd.editNothing"));
        if (amountPaise <= returnedPaise) return setError(t("upd.editReturned", { amount: money.fmt(returnedPaise) }));
        if (reason.trim().length < 3) return setError(t("upd.editReasonReq"));
        start(async () => {
          setError(null);
          const res = await apiMutate({
            path: `/orgs/${orgId}/fund-loans/${loanId}/edit`,
            body: { ...(amountChanged ? { amount: String(amountPaise / 100) } : {}), ...(rateChanged ? { monthlyRate: rate.trim() } : {}), reason: reason.trim() },
          });
          if (!res.ok) return setError(res.error);
          toast.success(t("upd.edited"));
          close();
          router.refresh();
        });
      }}
    >
      <FormError message={error} />
      <Field label={t("common.amountRs")} htmlFor="fl-edit-amt">
        <AmountInput id="fl-edit-amt" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label={t("upad.ratePerMonth")} htmlFor="fl-edit-rate">
        <Input id="fl-edit-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
      </Field>
      <Field label={t("upd.editReason")} htmlFor="fl-edit-reason">
        <Input id="fl-edit-reason" value={reason} placeholder={t("upd.editReasonPh")} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      </Field>
      {(amountChanged || rateChanged) && amountPaise !== null && rateOk && amountPaise > returnedPaise && (
        <FormNote tone="warn">
          {t("upd.editNote", { rate: rate.trim(), amount: money.fmt(newOutstanding), next: money.fmt(nextInterest) })}
          {diff > 0 && <span className="block">{t("upd.editCashOut", { diff: money.fmt(diff) })}</span>}
          {diff < 0 && <span className="block">{t("upd.editCashIn", { diff: money.fmt(-diff) })}</span>}
          {paidMonths > 0 && <span className="block">{t("upd.editPaidKept", { n: paidMonths })}</span>}
        </FormNote>
      )}
      {returnedPaise > 0 && <FormNote>{t("upd.editReturnedNote", { amount: money.fmt(returnedPaise) })}</FormNote>}
      <SubmitButton pending={pending} icon={<PencilLine />}>
        {t("upd.editSave")}
      </SubmitButton>
    </form>
  );
}

export function EditLoanDialog(props: Props) {
  const t = useT();
  return (
    <FormDialog trigger={<><PencilLine /> {t("upd.edit")}</>} triggerVariant="outline" title={t("upd.editTitle", { number: props.number })} description={t("upd.editDesc")} icon={<PencilLine />} tone="orange" openParam="edit">
      <Form {...props} />
    </FormDialog>
  );
}
