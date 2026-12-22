"use client";

import { useFromMenu } from "@/components/app/more-menu";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";

/**
 * Delete Mandal entries made by mistake — one (a button on its own screen) or many (tick them on
 * the Transactions screen). The server undoes each one and erases it with everything behind it.
 */

interface EraseResult {
  ok: boolean;
  erased: { id: string; number: string }[];
  failed: { id: string; number: string | null; error: string }[];
}

/** The confirm dialog and the call, shared by the bar and the single button. */
function EraseDialog({ ids, open, onOpenChange, title, onDone }: { ids: string[]; open: boolean; onOpenChange: (o: boolean) => void; title: string; onDone: (r: EraseResult) => void }) {
  const t = useT();
  const { orgId } = useParams<{ orgId: string }>();
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState<EraseResult["failed"]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      setError(null);
      setFailed([]);
      const res = await apiMutate<EraseResult>({ path: `/orgs/${orgId}/transactions/erase`, body: { ids, reason: reason.trim() || undefined } });
      if (!res.ok) return setError(res.error);
      const r = res.data;
      if (r.erased.length) toast.success(t("er.done", { n: r.erased.length }));
      if (r.failed.length) setFailed(r.failed);
      else {
        setReason("");
        onOpenChange(false);
      }
      onDone(r);
    });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setFailed([]);
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("er.desc")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="erase-reason">{t("er.reason")}</Label>
          <Input id="erase-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("er.reasonPh")} maxLength={300} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {failed.length > 0 && (
          <div role="alert" className="rounded-xl bg-destructive/8 p-3 text-sm ring-1 ring-destructive/25">
            <p className="font-semibold text-destructive">{t("er.someFailed", { n: failed.length })}</p>
            <ul className="mt-1 flex flex-col gap-1 text-xs">
              {failed.map((f) => (
                <li key={f.id}>
                  {f.number ? <span className="font-mono">{f.number}</span> : null}
                  {f.number ? " — " : ""}
                  {f.error}
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {failed.length ? t("er.close") : t("er.keep")}
          </Button>
          {failed.length === 0 && (
            <Button variant="destructive" onClick={run} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Trash2 />} {t("er.delete")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Delete" for one entry, on its own screen (a payment, an upad …). */
export function EraseButton({ transactionId, title, redirectTo, size = "sm", variant = "ghost", children }: { transactionId: string; title: string; redirectTo?: string; size?: "xs" | "sm" | "default"; variant?: "ghost" | "outline"; children?: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const menu = useFromMenu();
  const [openState, setOpenState] = useState(false);
  const open = menu ? menu.open : openState;
  const setOpen = menu ? menu.onOpenChange : setOpenState;
  return (
    <>
      {!menu && (
        <Button type="button" variant={variant} size={size} className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}>
          <Trash2 /> {children ?? t("er.delete")}
        </Button>
      )}
      <EraseDialog
        ids={[transactionId]}
        open={open}
        onOpenChange={setOpen}
        title={title}
        onDone={(r) => {
          if (r.erased.length && redirectTo) router.push(redirectTo);
          else router.refresh();
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ many at once (Transactions screen) */

const Ctx = createContext<{ selected: Set<string>; toggle: (id: string, on: boolean) => void; clear: () => void } | null>(null);

export function EraseSelection({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  return (
    <Ctx.Provider value={{ selected, toggle, clear: () => setSelected(new Set()) }}>
      {children}
      <EraseBar />
    </Ctx.Provider>
  );
}

/** The tick box on one row. */
export function EraseCheck({ id, label }: { id: string; label: string }) {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  return <Checkbox aria-label={label} checked={ctx.selected.has(id)} onCheckedChange={(on) => ctx.toggle(id, !!on)} className="size-5" />;
}

/** Shown while entries are ticked: how many, clear, delete. */
function EraseBar() {
  const t = useT();
  const router = useRouter();
  const ctx = useContext(Ctx)!;
  const [open, setOpen] = useState(false);
  const n = ctx.selected.size;
  if (n === 0) return null;
  return (
    <>
      <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 mx-auto mt-3 flex w-full max-w-md items-center gap-2 rounded-2xl bg-foreground px-3 py-2 text-background shadow-lg md:bottom-4">
        <span className="flex-1 text-sm font-semibold">{t("er.selected", { n })}</span>
        <Button size="sm" variant="ghost" className="text-background hover:bg-background/15 hover:text-background" onClick={ctx.clear}>
          <X /> {t("er.clear")}
        </Button>
        <Button size="sm" variant="destructive" onClick={() => setOpen(true)}>
          <Trash2 /> {t("er.delete")}
        </Button>
      </div>
      <EraseDialog
        ids={[...ctx.selected]}
        open={open}
        onOpenChange={setOpen}
        title={t("er.titleMany", { n })}
        onDone={(r) => {
          for (const e of r.erased) ctx.toggle(e.id, false);
          router.refresh();
        }}
      />
    </>
  );
}
