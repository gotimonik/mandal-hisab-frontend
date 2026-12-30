"use client";

import { useMemo, useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { HandCoins, NotebookPen } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { Money } from "@/components/app/money";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { apiMutate } from "@/lib/api-client";
import { newIdempotencyKey, todayISO } from "@/lib/format";
import { rupees } from "@/lib/schemas";
import { useLang, useT } from "@/i18n/client";
import { monthName } from "@/i18n/core";
import { useMoney } from "@/components/app/currency";
import { AmountInput, FormNote, MoreOptions, SubmitButton } from "@/components/app/form-bits";
import { formatDate } from "@/lib/format";
import { GuarantorSelect } from "@/features/guarantor/pick-guarantor";
import type { GuarantorMode } from "@/lib/types";
import { firstCycle, type CycleDays } from "./by-days";
import { InstallmentPlanNote, InstallmentStartField, MONTH, addMonths, installmentsApply, type InstallmentSetting } from "./installment-note";

interface Props {
  members: { _id: string; name: string; membershipNumber: string }[];
  accounts: { _id: string; name: string; balancePaise: number }[];
  defaultRate: string;
  defaultMemberId?: string;
  /** the Mandal returns upad in fixed monthly installments */
  installments?: InstallmentSetting;
  /** the Mandal counts upad interest by the day on its cycle of hapta due dates; null/absent = whole months */
  interestCycle?: CycleDays | null;
  /** whether another member stands guarantor */
  guarantorMode?: GuarantorMode;
}

const RATE = /^\d{1,3}(\.\d{1,4})?$/;

function Form({ members, accounts, defaultRate, defaultMemberId, installments, interestCycle, guarantorMode = "off" }: Props) {
  const [guarantorId, setGuarantorId] = useState("");
  const money = useMoney();
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const t = useT();
  const lang = useLang();
  const [memberId, setMemberId] = useState(defaultMemberId ?? "");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState(defaultRate);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?._id ?? "");
  // first installment month: blank = the month after the upad is given
  const [startMonth, setStartMonth] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => newIdempotencyKey("fl"));
  const [pending, start] = useTransition();
  const account = accounts.find((a) => a._id === accountId);
  const amountPaise = useMemo(() => {
    const p = rupees.safeParse(amount);
    return p.success ? Math.round(Number(p.data) * 100) : 0;
  }, [amount]);
  const monthly = RATE.test(rate) ? Math.round((amountPaise * Number(rate)) / 100) : 0;
  const firstMonth = date ? addMonths(date.slice(0, 7), 1) : "";
  const withInstallments = installmentsApply(amountPaise, installments);
  const instStart = startMonth || firstMonth;
  // by days: the part cycle it is given in, then the monthly rate (same sums as the server)
  const cycle = interestCycle && monthly > 0 && date ? firstCycle(amountPaise, rate, date, interestCycle) : null;
  const nextMonthName = (() => {
    const [y, m] = date.slice(0, 7).split("-").map(Number);
    return y ? monthName(lang, new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7)) : "";
  })();

  const save = () => {
    if (!memberId) return setError(t("upad.vMember"));
    const p = rupees.safeParse(amount);
    if (!p.success) return setError(p.error.issues[0].message);
    if (!RATE.test(rate) || Number(rate) <= 0) return setError(t("upad.vRate"));
    if (withInstallments && (!MONTH.test(instStart) || instStart < firstMonth)) return setError("Installments can start from the month after the upad is given");
    if (guarantorMode === "required" && !guarantorId) return setError(t("guar.vPick"));
    start(async () => {
      setError(null);
      const res = await apiMutate<{ loan: { _id: string; number: string } }>({ path: `/orgs/${orgId}/fund-loans`, body: { memberId, amount: p.data, monthlyRate: rate, date, installmentStartMonth: withInstallments ? instStart : undefined, note: note || undefined, accountId: accountId || undefined, guarantorId: guarantorId || undefined, idempotencyKey: key } });
      if (!res.ok) return setError(res.error);
      toast.success(t("upad.recorded", { number: res.data.loan.number }));
      close();
      router.push(`/org/${orgId}/fund-loans/${res.data.loan._id}`);
      router.refresh();
    });
  };

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <FormError message={error} />
      <Field label={t("upad.memberTaking")} htmlFor="fl-member">
        <NativeSelect id="fl-member" value={memberId} onChange={(e) => {
          setMemberId(e.target.value);
          if (e.target.value === guarantorId) setGuarantorId("");
        }}>
          <option value="">{t("upad.chooseMember")}</option>
          {members.map((m) => (
            <option key={m._id} value={m._id}>
              {m.name} ({m.membershipNumber})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t("common.amountRs")} htmlFor="fl-amt" hint={account ? <>{t("upad.fundCash")} <Money paise={account.balancePaise} /></> : undefined}>
        <AmountInput id="fl-amt" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("upad.ratePerMonth")} htmlFor="fl-rate">
          <Input id="fl-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Field label={t("upad.dateGiven")} htmlFor="fl-date">
          <Input id="fl-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      {accounts.length > 1 && (
        <Field label={t("upad.paidFrom")} htmlFor="fl-acc">
          <NativeSelect id="fl-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}
      {guarantorMode !== "off" && (
        <div className="flex flex-col gap-1.5">
          <GuarantorSelect id="fl-guar" value={guarantorId} onChange={setGuarantorId} members={members.filter((m) => m._id !== memberId)} label={t(guarantorMode === "required" ? "guar.guarantor" : "guar.whoOpt")} none={t(guarantorMode === "required" ? "guar.pick" : "guar.nobody")} />
          <p className="text-xs text-muted-foreground">{t("guar.giveNote")}</p>
        </div>
      )}
      <MoreOptions bare icon={<NotebookPen />} title={t("common.noteOptional")}>
        <Field label={t("common.noteOptional")} htmlFor="fl-note" className="sm:col-span-2">
          <Input id="fl-note" maxLength={300} placeholder={t("upad.notePh")} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </MoreOptions>
      {monthly > 0 &&
        (cycle ? (
          <FormNote>
            {cycle.full
              ? t("upad.willBeDueDaysFull", { amount: money.fmt(cycle.monthlyPaise), date: formatDate(cycle.due) })
              : t("upad.willBeDueDays", { part: money.fmt(cycle.partPaise), from: formatDate(cycle.from), to: formatDate(cycle.to), days: cycle.days, cycleDays: cycle.cycleDays, date: formatDate(cycle.due), amount: money.fmt(cycle.monthlyPaise) })}
          </FormNote>
        ) : (
          <FormNote>{t("upad.willBeDue", { amount: money.fmt(monthly), month: nextMonthName })}</FormNote>
        ))}
      {withInstallments && <InstallmentStartField id="fl-start" value={instStart} min={firstMonth} onChange={setStartMonth} />}
      <InstallmentPlanNote amountPaise={amountPaise} rate={rate} installments={installments} startMonth={instStart} />
      <SubmitButton pending={pending} icon={<HandCoins />}>
        {t("upad.give")}
      </SubmitButton>
    </form>
  );
}

export function GiveLoanDialog(props: Props & { defaultOpen?: boolean }) {
  const t = useT();
  return (
    <FormDialog defaultOpen={props.defaultOpen} trigger={<><HandCoins /> {t("upad.give")}</>} title={t("upad.giveTitle")} description={t("upad.giveDesc")} icon={<HandCoins />} tone="orange">
      <Form {...props} />
    </FormDialog>
  );
}
