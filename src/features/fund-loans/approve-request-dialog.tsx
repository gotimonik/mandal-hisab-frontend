"use client";

import { useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, HandCoins } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { apiMutate } from "@/lib/api-client";
import { todayISO } from "@/lib/format";
import { useT } from "@/i18n/client";
import { useMoney } from "@/components/app/currency";
import { FormNote, SubmitButton } from "@/components/app/form-bits";
import { InstallmentPlanNote, InstallmentStartField, MONTH, addMonths, installmentsApply, type InstallmentSetting } from "./installment-note";

const RATE = /^\d{1,3}(\.\d{1,4})?$/;

function Form({ requestId, amountPaise, defaultRate, installments, earlier = [], guarantorNote }: { requestId: string; amountPaise: number; defaultRate: string; installments?: InstallmentSetting; earlier?: string[]; guarantorNote?: "needed" | "waiting" }) {
  const [why, setWhy] = useState("");
  const money = useMoney();
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const t = useT();
  const [rate, setRate] = useState(defaultRate);
  const [date, setDate] = useState(todayISO());
  const [error, setError] = useState<string | null>(null);
  const [startMonth, setStartMonth] = useState("");
  const firstMonth = date ? addMonths(date.slice(0, 7), 1) : "";
  const withInstallments = installmentsApply(amountPaise, installments);
  const instStart = startMonth || firstMonth;
  const [pending, start] = useTransition();
  const monthly = RATE.test(rate) ? Math.round((amountPaise * Number(rate)) / 100) : 0;
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!RATE.test(rate) || Number(rate) <= 0) return setError(t("upad.vRateShort"));
        if (withInstallments && (!MONTH.test(instStart) || instStart < firstMonth)) return setError("Installments can start from the month after the upad is given");
        start(async () => {
          setError(null);
          const res = await apiMutate<{ number: string }>({ path: `/orgs/${orgId}/upad-requests/${requestId}/approve`, body: { monthlyRate: rate, date, installmentStartMonth: withInstallments ? instStart : undefined, ...(earlier.length ? { outOfTurnReason: why } : {}) } });
          if (!res.ok) return setError(res.error);
          toast.success(t("upad.approved", { number: res.data.number }));
          close();
          router.refresh();
        });
      }}
    >
      <FormError message={error} />
      <div className="bg-hero-warm rounded-2xl p-4 text-white">
        <p className="text-sm font-semibold">{t("upad.giveX", { amount: money.fmt(amountPaise) })}</p>
      </div>
      {guarantorNote && <FormNote tone="warn">{t(guarantorNote === "needed" ? "guar.mustAgree" : "guar.notAnswered")}</FormNote>}
      {/* others asked earlier: giving this one first needs a reason the whole Mandal can read */}
      {earlier.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 p-3 ring-1 ring-amber-500/25">
          <p className="mb-2 text-sm text-warning-ink">{t("uq.whyFirstDesc", { names: earlier.length > 3 ? `${earlier.slice(0, 3).join(", ")} +${earlier.length - 3}` : earlier.join(", ") })}</p>
          <Field label={t("uq.whyFirst")} htmlFor="ar-why" hint={t("uq.public")}>
            <Textarea id="ar-why" rows={2} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("uq.reasonPh")} />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("upad.ratePerMonth")} htmlFor="ar-rate">
          <Input id="ar-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Field label={t("upad.dateGiven")} htmlFor="ar-date">
          <Input id="ar-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      {monthly > 0 && <FormNote>{t("upad.perMonthFromNext", { amount: money.fmt(monthly) })}</FormNote>}
      {withInstallments && <InstallmentStartField id="ar-start" value={instStart} min={firstMonth} onChange={setStartMonth} />}
      <InstallmentPlanNote amountPaise={amountPaise} rate={rate} installments={installments} startMonth={instStart} />
      <SubmitButton pending={pending} disabled={pending || guarantorNote === "needed" || (earlier.length > 0 && why.trim().length < 3)} icon={<Check />}>
        {t("upad.approveGive")}
      </SubmitButton>
    </form>
  );
}

export function ApproveRequestDialog(props: { requestId: string; memberName: string; amountPaise: number; defaultRate: string; installments?: InstallmentSetting; /** names of those who asked earlier and still wait */ earlier?: string[]; /** needed: can't be given until a guarantor agrees; waiting: named, hasn't answered */ guarantorNote?: "needed" | "waiting" }) {
  const t = useT();
  return (
    <FormDialog trigger={t("common.approve")} triggerSize="sm" title={t("upad.approveTitle", { name: props.memberName })} icon={<HandCoins />} tone="orange">
      <Form {...props} />
    </FormDialog>
  );
}
