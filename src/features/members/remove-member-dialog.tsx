"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Field, FormError } from "@/components/app/field";
import { ChoicePills, FormNote, SubmitButton } from "@/components/app/form-bits";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { NativeSelect } from "@/components/app/native-select";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { apiRead } from "@/app/actions/api";
import { apiMutate } from "@/lib/api-client";

type LoginChoice = "move" | "keep" | "deactivate";

interface RemovalStatus {
  canRemove: boolean;
  blockers: string[];
  money: string[];
  login: { name: string; email: string; role: string; status: string; isSelf: boolean } | null;
  moveTo: { _id: string; name: string; membershipNumber: string }[];
  suggestedId: string | null;
}

function RemoveForm({ orgId, memberId, memberName }: { orgId: string; memberId: string; memberName: string }) {
  const t = useT();
  const router = useRouter();
  const close = useDialogClose();
  const [st, setSt] = useState<RemovalStatus | null>(null);
  const [choice, setChoice] = useState<LoginChoice | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let alive = true;
    apiRead<RemovalStatus>(`/orgs/${orgId}/members/${memberId}/removal`).then((r) => {
      if (!alive) return;
      if (!r.ok) return setError(r.error);
      setSt(r.data);
      // their original record was found: linking to it is what's wanted
      if (r.data.suggestedId) {
        setChoice("move");
        setMoveTo(r.data.suggestedId);
      }
    });
    return () => {
      alive = false;
    };
  }, [orgId, memberId]);

  if (!st)
    return error ? (
      <FormError message={error} />
    ) : (
      <div className="flex justify-center py-8 text-muted-foreground">
        <Loader2 className="animate-spin" />
      </div>
    );

  if (!st.canRemove)
    return (
      <div className="flex flex-col gap-3 text-sm">
        {st.blockers.map((b) => (
          <FormNote key={b} tone="warn">
            {b}
          </FormNote>
        ))}
        {st.money.length > 0 && (
          <>
            <p className="text-muted-foreground">{t("mship.rmMoney")}</p>
            <Link href={`/org/${orgId}/transactions?memberId=${memberId}`} className="font-semibold text-primary hover:underline" onClick={close}>
              {t("mship.rmEntries")}
            </Link>
          </>
        )}
      </div>
    );

  const options: { value: LoginChoice; label: string }[] = [
    ...(st.moveTo.length ? [{ value: "move" as const, label: t("mship.rmMove") }] : []),
    { value: "keep", label: t("mship.rmKeep") },
    ...(st.login?.isSelf ? [] : [{ value: "deactivate" as const, label: t("mship.rmOff") }]),
  ];
  const ready = !st.login || (choice === "move" ? !!moveTo : !!choice);

  const remove = () =>
    start(async () => {
      setError(null);
      const res = await apiMutate({
        path: `/orgs/${orgId}/members/${memberId}/remove`,
        body: { login: st.login ? choice : undefined, moveToMemberId: st.login && choice === "move" ? moveTo : undefined, reason: reason.trim() || undefined },
      });
      if (!res.ok) return setError(res.error);
      toast.success(t("mship.removed", { name: memberName }));
      close();
      // this member's page is gone
      router.replace(`/org/${orgId}/members`);
      router.refresh();
    });

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) remove();
      }}
    >
      <FormError message={error} />
      <FormNote tone="warn">{t("mship.rmWhat", { name: memberName })}</FormNote>
      {st.login && (
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-3">
          <p className="text-sm font-medium [overflow-wrap:anywhere]">{t("mship.rmLogin", { name: st.login.name, email: st.login.email })}</p>
          <ChoicePills label={t("mship.rmLogin", { name: st.login.name, email: st.login.email })} options={options} value={choice} onChange={setChoice} />
          {choice === "move" && (
            <Field label={t("mship.rmMoveTo")} htmlFor="rm-to" hint={t("mship.rmMoveHint")}>
              <NativeSelect id="rm-to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <option value="">{t("mship.rmPick")}</option>
                {st.moveTo.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name} ({m.membershipNumber})
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          {choice === "keep" && <p className="text-xs text-muted-foreground">{t("mship.rmKeepHint")}</p>}
          {choice === "deactivate" && <p className="text-xs text-muted-foreground">{t("mship.rmOffHint")}</p>}
        </div>
      )}
      <Field label={t("mship.reasonOpt")} htmlFor="rm-reason">
        <Input id="rm-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <SubmitButton pending={pending} disabled={!ready} variant="destructive" icon={<Trash2 />}>
        {t("mship.rmBtn")}
      </SubmitButton>
    </form>
  );
}

/** For admins: take off a member added by mistake (e.g. a second record from accepting a join request). */
export function RemoveMemberDialog({ open, onOpenChange, ...props }: { orgId: string; memberId: string; memberName: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  return (
    <FormDialog trigger={null} open={open} onOpenChange={onOpenChange} title={t("mship.removeTitle", { name: props.memberName })} description={t("mship.removeDesc")} icon={<Trash2 />} tone="rose">
      <RemoveForm {...props} />
    </FormDialog>
  );
}
