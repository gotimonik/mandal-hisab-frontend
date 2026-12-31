"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { IconChip } from "@/components/app/bits";
import { SubmitButton } from "@/components/app/form-bits";
import { apiRead } from "@/app/actions/api";
import { apiMutate } from "@/lib/api-client";
import { moneyFmt } from "@/lib/currency";
import { paiseToRupeeInput, todayISO } from "@/lib/format";
import type { Member, Org, Paged } from "@/lib/types";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** "Make a copy": a new Mandal with this one's rules and members, starting a fresh hisab. */
export function CopyMandalButton({ orgId, name, className }: { orgId: string; name: string; className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const label = t("copyM.button", { name });
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label} title={label} onClick={() => setOpen(true)} className={cn("flex size-10 shrink-0 items-center justify-center rounded-full transition-colors [&_svg]:size-[1.125rem]", className)}>
        <Copy />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="flex-row items-start gap-3">
            <IconChip tone="indigo" className="mt-0.5">
              <Copy />
            </IconChip>
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle>{t("copyM.title", { name })}</DialogTitle>
              <DialogDescription>{t("copyM.desc")}</DialogDescription>
            </div>
          </DialogHeader>
          {open && <CopyForm orgId={orgId} name={name} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CopyForm({ orgId, name }: { orgId: string; name: string }) {
  const t = useT();
  const router = useRouter();
  const [src, setSrc] = useState<{ members: number; symbol: string } | null>(null);
  const [newName, setNewName] = useState(t("copyM.newName", { name }));
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [hapta, setHapta] = useState("");
  const [members, setMembers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    let alive = true;
    void Promise.all([apiRead<Org>(`/orgs/${orgId}`), apiRead<Paged<Member>>(`/orgs/${orgId}/members?status=active&pageSize=1`)]).then(([o, m]) => {
      if (!alive) return;
      if (!o.ok) return setError(o.error);
      const h = o.data.settings.monthlyHapta;
      if (h) setHapta(paiseToRupeeInput(h.amountPaise));
      setSrc({ members: m.ok ? m.data.total : 0, symbol: moneyFmt(o.data.settings.currency).symbol });
    });
    return () => {
      alive = false;
    };
  }, [orgId]);

  const submit = () => {
    if (newName.trim().length < 3) return setError(t("copyM.vName"));
    if (!/^\d{4}-\d{2}$/.test(month)) return setError(t("copyM.vMonth"));
    setError(null);
    start(async () => {
      const r = await apiMutate<{ id: string; name: string }>({ path: `/me/mandals/${orgId}/copy`, body: { name: newName.trim(), haptaStartMonth: month, monthlyHaptaAmount: hapta.trim() || undefined, members } });
      if (!r.ok) return setError(Object.values(r.fieldErrors ?? {})[0] ?? r.error);
      toast.success(t("copyM.done", { name: r.data.name }));
      router.push(`/org/${r.data.id}`);
    });
  };

  if (!src && !error)
    return (
      <p className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {t("common.loading")}
      </p>
    );
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <FormError message={error} />
      <Field label={t("copyM.name")} htmlFor="cm-name">
        <Input id="cm-name" maxLength={120} value={newName} onChange={(e) => setNewName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <Field label={t("copyM.hapta", { cur: src?.symbol ?? "" })} htmlFor="cm-hapta">
          <Input id="cm-hapta" inputMode="decimal" value={hapta} onChange={(e) => setHapta(e.target.value)} />
        </Field>
        <Field label={t("copyM.from")} htmlFor="cm-month">
          <Input id="cm-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
      </div>
      {(src?.members ?? 0) > 0 && (
        <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-muted/60 px-3.5 py-2.5 font-semibold">
          <Checkbox checked={members} onCheckedChange={(v) => setMembers(v === true)} />
          {t("copyM.members", { n: src!.members })}
        </label>
      )}
      <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        <li className="flex gap-2">
          <Check className="mt-0.5 size-4 shrink-0 text-success" /> {t("copyM.yes")}
        </li>
        <li className="flex gap-2">
          <X className="mt-0.5 size-4 shrink-0 text-destructive" /> {t("copyM.no")}
        </li>
      </ul>
      <SubmitButton pending={pending} icon={<Copy />}>
        {t("copyM.submit")}
      </SubmitButton>
    </form>
  );
}
