"use client";

import { useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing, Plus, Vote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { SubmitButton } from "@/components/app/form-bits";
import { apiMutate } from "@/lib/api-client";
import { newIdempotencyKey, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Two ways, side by side: Yes / No or own choices; names shown or secret. */
function Pair({ label, value, onChange, options }: { label: string; value: boolean; onChange: (v: boolean) => void; options: { value: boolean; title: string; hint?: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button key={o.title} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn("min-h-12 rounded-2xl p-3 text-left ring-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50", value === o.value ? "bg-primary/10 ring-2 ring-primary" : "bg-card ring-foreground/10 hover:bg-muted")}>
            <span className="block text-sm font-bold">{o.title}</span>
            {o.hint && <span className="block text-xs leading-snug text-muted-foreground">{o.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Form({ timezone }: { timezone?: string }) {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const t = useT();
  const today = todayISO(timezone);
  const [question, setQuestion] = useState("");
  const [details, setDetails] = useState("");
  const [own, setOwn] = useState(false);
  const [options, setOptions] = useState(["", ""]);
  const [secret, setSecret] = useState(false);
  const [endsOn, setEndsOn] = useState(() => plusDays(today, 3));
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => newIdempotencyKey("pl"));
  const [pending, start] = useTransition();

  const save = () => {
    const list = options.map((o) => o.trim()).filter(Boolean);
    if (question.trim().length < 3) return setError(t("vote.vQuestion"));
    if (own && list.length < 2) return setError(t("vote.vOptions"));
    if (own && new Set(list.map((o) => o.toLowerCase())).size !== list.length) return setError(t("vote.vSame"));
    if (!endsOn) return setError(t("vote.vDate"));
    start(async () => {
      setError(null);
      const r = await apiMutate({ path: `/orgs/${orgId}/polls`, body: { question: question.trim(), details: details.trim() || undefined, options: own ? list : undefined, secret, endsOn, idempotencyKey: key } });
      if (!r.ok) return setError(Object.values(r.fieldErrors ?? {})[0] ?? r.error);
      toast.success(t("vote.asked"));
      close();
      router.refresh();
    });
  };

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <FormError message={error} />
      <Field label={t("vote.question")} htmlFor="pl-q">
        <Textarea id="pl-q" rows={2} maxLength={200} placeholder={t("vote.questionPh")} value={question} onChange={(e) => setQuestion(e.target.value)} />
      </Field>
      <Pair
        label={t("vote.choices")}
        value={own}
        onChange={setOwn}
        options={[
          { value: false, title: `${t("vote.yes")} / ${t("vote.no")}` },
          { value: true, title: t("vote.own") },
        ]}
      />
      {own && (
        <div className="flex flex-col gap-2">
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-1">
              <Input maxLength={80} aria-label={t("vote.choiceN", { n: i + 1 })} placeholder={t("vote.choiceN", { n: i + 1 })} value={o} onChange={(e) => setOptions(options.map((x, k) => (k === i ? e.target.value : x)))} />
              {options.length > 2 && (
                <Button type="button" variant="ghost" size="icon" aria-label={t("vote.removeChoice", { n: i + 1 })} onClick={() => setOptions(options.filter((_, k) => k !== i))}>
                  <X />
                </Button>
              )}
            </div>
          ))}
          {options.length < 6 && (
            <Button type="button" variant="ghost" className="self-start text-primary" onClick={() => setOptions([...options, ""])}>
              <Plus /> {t("vote.addChoice")}
            </Button>
          )}
        </div>
      )}
      <Pair
        label={t("vote.kind")}
        value={secret}
        onChange={setSecret}
        options={[
          { value: false, title: t("vote.openKind"), hint: t("vote.openHint") },
          { value: true, title: t("vote.secretKind"), hint: t("vote.secretHint") },
        ]}
      />
      <Field label={t("vote.lastDay")} htmlFor="pl-end">
        <Input id="pl-end" type="date" min={today} max={plusDays(today, 60)} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
      </Field>
      <Field label={t("vote.details")} htmlFor="pl-d">
        <Textarea id="pl-d" rows={2} maxLength={1000} placeholder={t("vote.detailsPh")} value={details} onChange={(e) => setDetails(e.target.value)} />
      </Field>
      <SubmitButton pending={pending} icon={<BellRing />}>
        {t("vote.send")}
      </SubmitButton>
    </form>
  );
}

export function NewVoteDialog({ timezone, defaultOpen }: { timezone?: string; defaultOpen?: boolean }) {
  const t = useT();
  return (
    <FormDialog defaultOpen={defaultOpen} trigger={<><Vote /> {t("vote.ask")}</>} title={t("vote.askTitle")} description={t("vote.askDesc")} icon={<Vote />} tone="violet">
      <Form timezone={timezone} />
    </FormDialog>
  );
}
