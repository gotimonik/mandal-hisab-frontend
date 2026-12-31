"use client";

import { useState, useTransition } from "react";
import { Eye, House, Loader2, Lock, PencilLine } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FormError } from "@/components/app/field";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";

export interface FamilyPreview {
  bookId: string;
  name: string;
  owner: string;
  people: number;
  joined: boolean;
}

/** An invitation to a family book: what it is, then one tap to join it. */
export function FamilyJoin({ code, preview, failed }: { code: string; preview: FamilyPreview | null; failed: string | null }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // a full load: Personal Hisab on this device goes to that book (src/proxy.ts)
  const open = (id: string) => window.location.assign(`/personal?book=${id}`);
  return (
    <Card className="mx-auto max-w-md gap-0 overflow-hidden p-0">
      <div className="bg-hero flex flex-col items-center gap-2 px-6 py-7 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
          <House className="size-7" />
        </span>
        {preview && <p className="text-[0.9375rem] text-white/85">{t("fam.joinTitle", { name: preview.owner })}</p>}
        <h1 className="text-2xl font-extrabold tracking-tight">{preview?.name ?? t("fresh.family")}</h1>
        {preview && <p className="text-sm text-white/80">{t("fam.joinPeople", { n: preview.people })}</p>}
      </div>
      <CardContent className="flex flex-col gap-4 p-5">
        <FormError message={error ?? failed ?? (preview ? null : t("fam.ended"))} />
        {preview ? (
          <>
            <ul className="flex flex-col gap-3 text-[0.9375rem] [&_li]:flex [&_li]:items-start [&_li]:gap-3 [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-primary">
              <li><Eye /> {t("fam.join1")}</li>
              <li><PencilLine /> {t("fam.join2")}</li>
              <li><Lock /> {t("fam.join3")}</li>
            </ul>
            <Button
              size="lg"
              disabled={pending}
              onClick={() => {
                if (preview.joined) return open(preview.bookId);
                start(async () => {
                  const r = await apiMutate<{ bookId: string }>({ path: `/me/personal/family/${code}`, body: {} });
                  if (!r.ok) return setError(r.error);
                  open(r.data.bookId);
                });
              }}
            >
              {pending && <Loader2 className="animate-spin" />} {t(preview.joined ? "fam.joinOpen" : "fam.join", { book: preview.name })}
            </Button>
          </>
        ) : (
          <a href="/personal" className={buttonVariants({ variant: "outline", size: "lg" })}>
            {t("fam.goPersonal")}
          </a>
        )}
      </CardContent>
    </Card>
  );
}
