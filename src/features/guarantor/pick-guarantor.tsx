"use client";

import { useEffect, useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Handshake } from "lucide-react";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { FormNote, SubmitButton } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/native-select";
import { apiRead } from "@/app/actions/api";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";

export interface Choice {
  _id: string;
  name: string;
}

/** The members someone can ask to stand guarantor (names only), read when the form opens. */
export function useGuarantorChoices(on: boolean): Choice[] | null {
  const { orgId } = useParams<{ orgId: string }>();
  const [list, setList] = useState<Choice[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void apiRead<{ members: Choice[] }>(`/orgs/${orgId}/me/guarantor-choices`).then((r) => live && setList(r.ok ? r.data.members : []));
    return () => {
      live = false;
    };
  }, [on, orgId]);
  return list;
}

export function GuarantorSelect({ id, value, onChange, members, label, none }: { id: string; value: string; onChange: (v: string) => void; members: Choice[] | null; label: string; /** the words for "nobody" */ none: string }) {
  return (
    <Field label={label} htmlFor={id}>
      <NativeSelect id={id} value={value} disabled={!members} onChange={(e) => onChange(e.target.value)}>
        <option value="">{none}</option>
        {members?.map((m) => (
          <option key={m._id} value={m._id}>
            {m.name}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

interface Props {
  /** where the choice is sent */
  path: string;
  /** left out: read from the server (a member asking) */
  members?: Choice[];
  current?: string;
  /** the guarantor can be taken off */
  canClear?: boolean;
  note: string;
}
function Form({ path, members, current = "", canClear = false, note }: Props) {
  const t = useT();
  const router = useRouter();
  const close = useDialogClose();
  const read = useGuarantorChoices(!members);
  const [id, setId] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!id && !canClear) return setError(t("guar.vPick"));
        start(async () => {
          setError(null);
          const r = await apiMutate({ path, body: { memberId: id || null } });
          if (!r.ok) return setError(r.error);
          toast.success(t("guar.saved"));
          close();
          router.refresh();
        });
      }}
    >
      <FormError message={error} />
      <GuarantorSelect id="gu-pick" value={id} onChange={setId} members={members ?? read} label={t("guar.guarantor")} none={canClear ? t("guar.nobody") : t("guar.pick")} />
      <FormNote>{note}</FormNote>
      <SubmitButton pending={pending} icon={<Handshake />}>
        {t("guar.save")}
      </SubmitButton>
    </form>
  );
}

/** Name or change the guarantor. */
export function GuarantorDialog({ trigger, variant = "outline", ...props }: Props & { trigger: string; variant?: "outline" | "ghost" }) {
  const t = useT();
  return (
    <FormDialog trigger={<><Handshake /> {trigger}</>} triggerSize="sm" triggerVariant={variant} title={t("guar.guarantor")} description={t("guar.what")} icon={<Handshake />} tone="orange">
      <Form {...props} />
    </FormDialog>
  );
}
