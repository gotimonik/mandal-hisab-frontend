"use client";

import { useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUp } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { SubmitButton } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/native-select";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";

function Form({ requestId, name, before }: { requestId: string; name: string; before: string[] }) {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const close = useDialogClose();
  const t = useT();
  const [place, setPlace] = useState("1");
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await apiMutate({ path: `/orgs/${orgId}/upad-requests/${requestId}/move`, body: { place: Number(place), reason: why } });
          if (!r.ok) return setError(r.error);
          toast.success(t("uq.movedDone", { name, n: place }));
          close();
          router.refresh();
        });
      }}
    >
      <FormError message={error} />
      <Field label={t("uq.newPlace")} htmlFor="uq-place">
        <NativeSelect id="uq-place" value={place} onChange={(e) => setPlace(e.target.value)}>
          {before.map((n, i) => (
            <option key={i} value={i + 1}>
              {i === 0 ? t("uq.first") : t("uq.before", { n: i + 1, name: n })}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t("uq.reason")} htmlFor="uq-why" hint={t("uq.public")}>
        <Textarea id="uq-why" rows={2} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("uq.reasonPh")} />
      </Field>
      <SubmitButton pending={pending} disabled={pending || why.trim().length < 3} icon={<ArrowUp />}>
        {t("uq.moveUp")}
      </SubmitButton>
    </form>
  );
}

/** Put a member earlier in the upad queue. `before`: the names of those ahead now, first to last. */
export function MoveUpDialog({ requestId, name, before }: { requestId: string; name: string; before: string[] }) {
  const t = useT();
  return (
    <FormDialog trigger={<><ArrowUp /> {t("uq.moveUp")}</>} triggerSize="sm" triggerVariant="ghost" title={t("uq.moveTitle", { name })} description={t("uq.moveDesc")} icon={<ArrowUp />} tone="orange">
      <Form requestId={requestId} name={name} before={before} />
    </FormDialog>
  );
}
