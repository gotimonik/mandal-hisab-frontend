"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { FormDialog } from "@/components/app/form-dialog";
import { deleteAccountAction } from "@/app/actions/auth";
import { useT } from "@/i18n/client";

export interface DeletePreview {
  email: string;
  platformAdmin: boolean;
  blockers: { _id: string; name: string }[];
  mandalsDeleted: { _id: string; name: string }[];
  mandalsLeft: { _id: string; name: string }[];
}

/**
 * Account → Delete account. Says plainly what goes and what stays, stops when the person is the
 * only admin of a Mandal others use, and asks them to type DELETE.
 */
export function DeleteAccount({ preview }: { preview: DeletePreview }) {
  const t = useT();
  return (
    <FormDialog trigger={<><Trash2 /> {t("del.button")}</>} triggerVariant="destructive" title={t("del.title")} icon={<Trash2 />} tone="rose">
      <DeleteBody preview={preview} />
    </FormDialog>
  );
}

function DeleteBody({ preview: p }: { preview: DeletePreview }) {
  const t = useT();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (p.platformAdmin) return <Note>{t("del.platformAdmin")}</Note>;
  if (p.blockers.length > 0) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <Note>{t("del.blocked")}</Note>
        <ul className="flex flex-col gap-1.5">
          {p.blockers.map((b) => (
            <li key={b._id} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 ring-1 ring-foreground/10">
              <b className="truncate">{b.name}</b>
              <Link href={`/org/${b._id}/users`} className="shrink-0 text-primary underline-offset-4 hover:underline">
                {t("del.makeAdmin")}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const ok = typed.trim() === "DELETE";
  const submit = () =>
    start(async () => {
      setError(null);
      const r = await deleteAccountAction();
      if (!r.ok) return setError(r.error);
      router.replace("/login?deleted=1");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>{t("del.intro", { email: p.email })}</p>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        <li>{t("del.goes1")}</li>
        <li>{t("del.goes2")}</li>
        <li>{t("del.goes3")}</li>
      </ul>
      {p.mandalsDeleted.length > 0 && (
        <div className="rounded-xl bg-rose-500/8 p-3 ring-1 ring-rose-500/25">
          <p className="flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-200">
            <AlertTriangle className="size-4 shrink-0" /> {t("del.mandalsGo")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("del.mandalsGoHint")}</p>
          <ul className="mt-1.5 list-disc pl-5 font-medium">
            {p.mandalsDeleted.map((m) => (
              <li key={m._id}>{m.name}</li>
            ))}
          </ul>
        </div>
      )}
      {p.mandalsLeft.length > 0 && (
        <div className="rounded-xl bg-muted/50 p-3 ring-1 ring-foreground/10">
          <p className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="size-4 shrink-0" /> {t("del.mandalsStay")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("del.mandalsStayHint")}</p>
          <ul className="mt-1.5 list-disc pl-5">
            {p.mandalsLeft.map((m) => (
              <li key={m._id}>{m.name}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="font-semibold text-rose-700 dark:text-rose-300">{t("del.permanent")}</p>
      <Field label={t("del.typeLabel")} htmlFor="del-confirm">
        <Input id="del-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="DELETE" />
      </Field>
      <FormError message={error} />
      <Button variant="destructive" size="lg" disabled={!ok || pending} onClick={submit}>
        {pending ? <Loader2 className="animate-spin" /> : <Trash2 />} {t("del.confirm")}
      </Button>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-amber-500/10 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-100">{children}</p>;
}
