"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/app/native-select";
import { FormError } from "@/components/app/field";
import { FormNote } from "@/components/app/form-bits";
import { MemberAvatar } from "@/components/app/bits";
import { apiMutate, apiRead } from "@/app/actions/api";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

export interface CopySource {
  _id: string;
  name: string;
  members: number;
}
export interface Candidate {
  _id: string;
  name: string;
  membershipNumber?: string;
  phone?: string | null;
  already: boolean;
}

/** Pick a Mandal of mine, tick its members, copy them here (details only, never money). */
export function CopyMembersForm({ orgId, sources, initial }: { orgId: string; sources: CopySource[]; initial?: { from: string; items: Candidate[] } }) {
  const t = useT();
  const router = useRouter();
  const [from, setFrom] = useState(initial?.from ?? "");
  const [items, setItems] = useState<Candidate[] | null>(initial?.items ?? null);
  const [loading, setLoading] = useState(false);
  // everyone new is ticked to start with: the usual case is "copy them all"
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initial?.items.filter((m) => !m.already).map((m) => m._id)));
  const [enroll, setEnroll] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = async (id: string) => {
    setFrom(id);
    setItems(null);
    setPicked(new Set());
    setError(null);
    if (!id) return;
    setLoading(true);
    const r = await apiRead<{ items: Candidate[] }>(`/orgs/${orgId}/members-copy/from/${id}`);
    setLoading(false);
    if (!r.ok) return setError(r.error);
    setItems(r.data.items);
    setPicked(new Set(r.data.items.filter((m) => !m.already).map((m) => m._id)));
  };

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const copy = () =>
    start(async () => {
      setError(null);
      const r = await apiMutate<{ created: number; skipped: { name: string }[] }>({
        path: `/orgs/${orgId}/members-copy`,
        body: { fromOrgId: from, memberIds: [...picked], enrollInMonthlyHapta: enroll },
      });
      if (!r.ok) return setError(r.error);
      toast.success(t("across.copy.copied", { n: r.data.created }), r.data.skipped.length ? { description: t("across.copy.skippedN", { n: r.data.skipped.length }) } : undefined);
      router.push(`/org/${orgId}/members`);
      router.refresh();
    });

  if (!sources.length) return <FormNote>{t("across.copy.noSources")}</FormNote>;
  const fresh = items?.filter((m) => !m.already) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {t("across.copy.from")}
        <NativeSelect value={from} onChange={(e) => void load(e.target.value)}>
          <option value="">{t("across.copy.choose")}</option>
          {sources.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} · {t("across.all.membersN", { n: s.members })}
            </option>
          ))}
        </NativeSelect>
      </label>
      <FormError message={error} />
      {loading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {t("across.copy.loading")}
        </p>
      )}
      {items && items.length === 0 && <FormNote>{t("across.copy.none")}</FormNote>}
      {items && items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <b className="flex-1">{t("across.copy.selectedN", { n: picked.size })}</b>
            <Button type="button" variant="outline" size="sm" onClick={() => setPicked(new Set(fresh.map((m) => m._id)))}>
              {t("across.copy.selectAll")}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPicked(new Set())}>
              {t("across.copy.clear")}
            </Button>
          </div>
          <ul className="flex flex-col divide-y divide-foreground/[0.06] overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
            {items.map((m) => {
              const on = picked.has(m._id);
              return (
                <li key={m._id}>
                  <button
                    type="button"
                    disabled={m.already}
                    onClick={() => toggle(m._id)}
                    aria-pressed={on}
                    className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left", m.already ? "opacity-60" : "hover:bg-muted/50")}
                  >
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-md ring-1", on ? "bg-primary text-primary-foreground ring-primary" : "ring-foreground/25")}>{on && <Check className="size-3.5" />}</span>
                    <MemberAvatar name={m.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{m.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[m.membershipNumber, m.phone].filter(Boolean).join(" · ")}</span>
                    </span>
                    {m.already && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{t("across.copy.already")}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={enroll} onChange={(e) => setEnroll(e.target.checked)} />
            {t("across.copy.enroll")}
          </label>
          <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur lg:bottom-4">
            <div className="mx-auto flex max-w-3xl justify-end">
              <Button onClick={copy} disabled={pending || picked.size === 0} className="w-full sm:w-auto">
                {pending ? <Loader2 className="animate-spin" /> : <Copy />} {t("across.copy.copyN", { n: picked.size })}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
