"use client";

import { useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { HandCoins, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { Money } from "@/components/app/money";
import { useMoney } from "@/components/app/currency";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { apiMutate } from "@/lib/api-client";
import { formatDate, newIdempotencyKey } from "@/lib/format";
import type { GuarantorMode, MyUpadRequests } from "@/lib/types";
import { GuarantorSelect, useGuarantorChoices } from "@/features/guarantor/pick-guarantor";
import { readyWhen } from "@/lib/upad-queue";
import { rupees } from "@/lib/schemas";
import { useT } from "@/i18n/client";
import { AmountInput, FormNote, SubmitButton } from "@/components/app/form-bits";
import { isTouchDevice } from "@/lib/touch";

/** Member asks for upad. Can't be more than the cash the Mandal has available. */
function Form({ availablePaise, upadOutPaise = 0, waiting, guarantorMode = "off" }: { availablePaise: number; upadOutPaise?: number; waiting?: MyUpadRequests["waiting"]; guarantorMode?: GuarantorMode }) {
  const choices = useGuarantorChoices(guarantorMode !== "off");
  const [guarantorId, setGuarantorId] = useState("");
  const money = useMoney();
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const t = useT();
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => newIdempotencyKey("ur"));
  const [pending, start] = useTransition();
  const parsed = rupees.safeParse(amount);
  const wanted = parsed.success ? Math.round(Number(parsed.data) * 100) : 0;
  // the most there can be within the months the server worked out (without them: what there is now)
  const most = availablePaise + (waiting?.coming.at(-1)?.totalPaise ?? 0);
  const over = wanted > most;
  const when = waiting && wanted > 0 && !over ? readyWhen(waiting.askedPaise + wanted, availablePaise, waiting.coming) : undefined;

  const save = () => {
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (over) return setError(waiting ? t("uq.tooMuch") : t("upad.overAvailable"));
    if (guarantorMode === "required" && !guarantorId) return setError(t("guar.vPick"));
    start(async () => {
      setError(null);
      const res = await apiMutate({ path: `/orgs/${orgId}/me/upad-requests`, body: { amount: parsed.data, purpose: purpose || undefined, guarantorId: guarantorId || undefined, idempotencyKey: key } });
      if (!res.ok) return setError(res.error);
      toast.success(t("upad.requestSent"));
      close();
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
      <div className="bg-hero-warm rounded-2xl px-4 py-3 text-white">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-white/90">{t("upad.available")}</span>
          <Money paise={availablePaise} className="text-lg font-extrabold tabular-nums" />
        </div>
        {upadOutPaise > 0 && <p className="mt-1 text-xs text-white/85">{t("upad.availableWhy", { fund: money.fmt(availablePaise + upadOutPaise), out: money.fmt(upadOutPaise) })}</p>}
      </div>
      <Field label={t("upad.amountNeeded")} htmlFor="ur-amt" error={over ? (waiting ? t("uq.tooMuch") : t("upad.moreThanAvailable")) : undefined}>
        <AmountInput id="ur-amt" autoFocus={!isTouchDevice()} aria-invalid={over || undefined} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      {waiting && (
        <div aria-live="polite" className="rounded-2xl bg-sky-500/8 px-3.5 py-3 text-sm ring-1 ring-sky-500/20">
          <p>{waiting.count > 0 ? t("uq.askAhead", { n: waiting.count, amount: money.short(waiting.askedPaise) }) : t("uq.askFirst")}</p>
          {when !== undefined && <p className="mt-0.5 font-semibold">{when === "now" ? t("uq.askNow") : when ? t("uq.askOn", { date: formatDate(when) }) : t("uq.askNoDate")}</p>}
        </div>
      )}
      <Field label={t("upad.purposeOptional")} htmlFor="ur-purpose">
        <Input id="ur-purpose" maxLength={300} placeholder={t("upad.purposePh")} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      </Field>
      {guarantorMode !== "off" && (
        <div className="flex flex-col gap-2">
          <GuarantorSelect id="ur-guar" value={guarantorId} onChange={setGuarantorId} members={choices} label={t(guarantorMode === "required" ? "guar.whoReq" : "guar.whoOpt")} none={t(guarantorMode === "required" ? "guar.pick" : "guar.nobody")} />
          {guarantorId && <p className="text-xs text-muted-foreground">{t("guar.askNote")}</p>}
        </div>
      )}
      <FormNote>{waiting ? t("uq.request") : t("upad.requestNote")}</FormNote>
      <SubmitButton pending={pending} disabled={pending || over || most <= 0} icon={<Send />}>
        {t("upad.sendRequest")}
      </SubmitButton>
    </form>
  );
}

export function RequestUpadDialog({ availablePaise, upadOutPaise, waiting, guarantorMode, size = "default", variant = "default", defaultOpen }: { availablePaise: number; upadOutPaise?: number; waiting?: MyUpadRequests["waiting"]; guarantorMode?: GuarantorMode; size?: "default" | "sm"; variant?: "default" | "outline"; defaultOpen?: boolean }) {
  const t = useT();
  return (
    <FormDialog defaultOpen={defaultOpen} trigger={<><HandCoins /> {t("upad.request")}</>} triggerSize={size} triggerVariant={variant} title={t("upad.request")} description={t("upad.requestDesc")} icon={<HandCoins />} tone="orange">
      <Form availablePaise={availablePaise} upadOutPaise={upadOutPaise} waiting={waiting} guarantorMode={guarantorMode} />
    </FormDialog>
  );
}
