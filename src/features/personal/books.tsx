"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { BookOpen, Check, CheckCircle2, ChevronDown, Loader2, Plus, RotateCcw, Settings2, Trash2, UsersRound } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { SubmitButton } from "@/components/app/form-bits";
import { IconChip } from "@/components/app/bits";
import { localMutate as apiMutate } from "./offline/store";
import { isGuest, resetGuest, switchBook, syncPersonal, usePersonalStore } from "./offline/store";
import { apiMutate as serverMutate } from "@/lib/api-client";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Personal Hisab books: separate hisabs under one login ("Personal", "Office" …). */
export interface PBook {
  _id: string;
  name: string;
  isMain: boolean;
  shared?: boolean;
  mine?: boolean;
}
export interface BookList {
  activeId: string;
  max: number;
  books: PBook[];
}

/** The main book is called "Personal" until renamed — shown in the person's language. */
export const bookName = (t: ReturnType<typeof useT>, b: Pick<PBook, "name" | "isMain">) => (b.isMain && b.name === "Personal" ? t("ph.books.defaultMain") : b.name);

/** Switch this device to another book and show the same section of it. */
function useSwitchBook(list: BookList) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  void list;
  const go = (book: PBook, message?: string) =>
    start(async () => {
      // this device's copy of that book shows at once (works offline; the server is told when it can be)
      await switchBook(book._id);
      // a wallet / category page belongs to the old book: go to its section's list instead
      const section = pathname.split("/").slice(0, 3).join("/") || "/personal";
      toast.success(message ?? t("ph.books.switched", { name: bookName(t, book) }));
      const to = section === "/personal/books" ? "/personal" : section;
      if (to === pathname) return;
      // offline, a kept page opens only the plain way (public/sw.js)
      if (navigator.onLine === false && navigator.serviceWorker?.controller) window.location.assign(to);
      else router.push(to);
    });
  return { go, pending };
}

/** The current book, at the top of every Personal Hisab page: switch, add or manage books. */
export function BookSwitcher({ list: fallback }: { list?: BookList }) {
  const t = useT();
  // the device's copy: switching, adding and renaming work offline
  const list = usePersonalStore().books ?? fallback;
  if (!list) return <div className="mb-3 h-12" />;
  return <Switcher list={list} t={t} />;
}

function Switcher({ list, t }: { list: BookList; t: ReturnType<typeof useT> }) {
  const [creating, setCreating] = useState(false);
  const { go, pending } = useSwitchBook(list);
  const active = list.books.find((b) => b._id === list.activeId) ?? list.books[0];
  return (
    <>
      {/* phones: with a single book there is nothing to switch, so the page starts with the money (a second book is under More › Books) */}
      <div className={cn("no-print mb-3 flex items-center gap-2", list.books.length === 1 && "max-lg:hidden")}>
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={t("ph.books.switch")} className="flex h-12 max-w-full shrink-0 items-center gap-2.5 rounded-2xl bg-card p-1 pr-3.5 text-[0.9375rem] ring-1 ring-border transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              {pending ? <Loader2 className="size-[1.125rem] animate-spin" /> : active.shared ? <UsersRound className="size-[1.125rem]" /> : <BookOpen className="size-[1.125rem]" />}
            </span>
            <span className="truncate font-semibold">{bookName(t, active)}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t("ph.books.title")}</DropdownMenuLabel>
              {list.books.map((b) => (
                <DropdownMenuItem key={b._id} onClick={() => b._id !== active._id && go(b)}>
                  {b.shared ? <UsersRound /> : <BookOpen />}
                  <span className="min-w-0 flex-1 truncate">{bookName(t, b)}</span>
                  {b.isMain && <span className="text-[10px] font-semibold text-muted-foreground uppercase">{t("ph.books.main")}</span>}
                  {b._id === active._id && <Check />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {list.books.length < list.max && (
              <DropdownMenuItem onClick={() => setCreating(true)}>
                <Plus /> {t("ph.books.new")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem render={<Link href="/personal/books" />}>
              <Settings2 /> {t("ph.books.manage")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {list.books.length === 1 && list.max > 1 && (
          // nudge: most people don't know a second book is possible
          <button type="button" onClick={() => setCreating(true)} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10">
            <Plus className="size-3.5" /> {t("ph.books.addAnother")}
          </button>
        )}
      </div>
      <NewBookDialog open={creating} onOpenChange={setCreating} onCreated={(b) => go(b, t("ph.books.created", { name: b.name }))} />
    </>
  );
}

function NewBookDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (b: PBook) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setName("");
          setError(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-3">
          <IconChip tone="emerald" className="mt-0.5">
            <BookOpen />
          </IconChip>
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle>{t("ph.books.new")}</DialogTitle>
            <DialogDescription>{t("ph.books.newDesc")}</DialogDescription>
          </div>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return setError(t("ph.books.vName"));
            start(async () => {
              const res = await apiMutate<{ book: PBook }>({ path: "/me/personal/books", body: { name: name.trim() } });
              if (!res.ok) return setError(res.error);
              onOpenChange(false);
              setName("");
              onCreated(res.data.book);
            });
          }}
        >
          <FormError message={error} />
          <Field label={t("ph.books.name")} htmlFor="pb-name">
            <Input id="pb-name" autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("ph.books.namePh")} />
          </Field>
          <SubmitButton pending={pending} icon={<CheckCircle2 />}>
            {t("ph.books.create")}
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ the Books page */

/** Every book: open, rename, delete (extra books only, after typing the name). */
export function BooksManager({ list: fallback }: { list?: BookList }) {
  const list = usePersonalStore().books ?? fallback;
  if (!list) return null;
  return <Manager list={list} />;
}

function Manager({ list }: { list: BookList }) {
  const t = useT();
  const [creating, setCreating] = useState(false);
  const { go, pending } = useSwitchBook(list);
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {list.books.map((b) => (
          <li key={b._id} className={cn("rounded-2xl bg-card p-3.5 shadow-card ring-1 ring-foreground/[0.06]", b._id === list.activeId && "ring-2 ring-emerald-500/40")}>
            <div className="flex items-center gap-3">
              <IconChip tone={b.isMain ? "emerald" : b.shared ? "rose" : "sky"}>
                {b.shared ? <UsersRound /> : <BookOpen />}
              </IconChip>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{bookName(t, b)}</p>
                <p className="text-xs text-muted-foreground">{b.isMain ? t("ph.books.mainNote") : b.shared ? t(b.mine === false ? "fam.joinedNote" : "fam.sharedNote") : t("ph.books.extraNote")}</p>
              </div>
              {b._id === list.activeId ? (
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{t("ph.books.current")}</span>
              ) : (
                <Button variant="outline" size="sm" disabled={pending} onClick={() => go(b)}>
                  {t("ph.books.open")}
                </Button>
              )}
            </div>
            {b.mine !== false && <div className="mt-2 flex flex-wrap gap-1.5 pl-[3.25rem]">
              <RenameBook book={b} />
              <ResetBook book={b} active={b._id === list.activeId} />
              {!b.isMain && <DeleteBook book={b} />}
            </div>}
          </li>
        ))}
      </ul>
      {list.books.length < list.max ? (
        <Button variant="outline" className="h-11 rounded-2xl border-dashed" onClick={() => setCreating(true)}>
          <Plus /> {t("ph.books.new")}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{t("ph.books.limit", { n: list.max })}</p>
      )}
      <NewBookDialog open={creating} onOpenChange={setCreating} onCreated={(b) => go(b, t("ph.books.created", { name: b.name }))} />
    </div>
  );
}

function RenameBook({ book }: { book: PBook }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(bookName(t, book));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="ghost" size="xs" onClick={() => setOpen(true)}>
        {t("ph.books.rename")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("ph.books.rename")}</DialogTitle>
          </DialogHeader>
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return setError(t("ph.books.vName"));
              start(async () => {
                const res = await apiMutate({ path: `/me/personal/books/${book._id}`, method: "PATCH", body: { name: name.trim() } });
                if (!res.ok) return setError(res.error);
                toast.success(t("ph.books.renamed"));
                setOpen(false);
              });
            }}
          >
            <FormError message={error} />
            <Field label={t("ph.books.name")} htmlFor={`pb-rn-${book._id}`}>
              <Input id={`pb-rn-${book._id}`} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <SubmitButton pending={pending} icon={<CheckCircle2 />}>
              {t("common.save")}
            </SubmitButton>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Start a book afresh: its entries, udhar, household hisab, occasions and reminders are deleted
 * and every wallet starts from ₹0; wallets, categories and budgets stay. Needs the internet (it
 * happens on the server); anything made offline is sent first, and the phone's copy is refreshed after.
 */
function ResetBook({ book, active }: { book: PBook; active: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const matches = typed.trim().toLocaleLowerCase() === book.name.trim().toLocaleLowerCase();
  return (
    <>
      <Button variant="ghost" size="xs" onClick={() => setOpen(true)}>
        <RotateCcw /> {t("ph.books.reset")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setTyped("");
            setError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="flex-row items-start gap-3">
            <IconChip tone="amber" className="mt-0.5">
              <RotateCcw />
            </IconChip>
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle>{t("ph.books.resetTitle", { name: book.name })}</DialogTitle>
              <DialogDescription>{t("ph.books.resetDesc")} {book.shared && t("fam.resetToo")}</DialogDescription>
            </div>
          </DialogHeader>
          <ul className="grid gap-1.5 rounded-2xl bg-muted/60 p-3 text-sm">
            <li className="flex gap-2"><Trash2 className="mt-0.5 size-4 shrink-0 text-destructive" /> {t("ph.books.resetGoes")}</li>
            <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {t("ph.books.resetStays")}</li>
          </ul>
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!matches) return;
              // without an account it's all on this phone: start the book afresh right here
              if (isGuest())
                return start(async () => {
                  await resetGuest();
                  toast.success(t("ph.books.resetDone", { name: book.name }));
                  setOpen(false);
                });
              if (navigator.onLine === false) return setError(t("ph.books.resetOffline"));
              start(async () => {
                // send anything made offline first, so nothing waiting comes back after the reset
                if (active) await syncPersonal();
                const res = await serverMutate({ path: `/me/personal/books/${book._id}/reset`, body: { confirmName: typed.trim() } });
                if (!res.ok) return setError(res.error);
                if (active) await syncPersonal();
                toast.success(t("ph.books.resetDone", { name: book.name }));
                setOpen(false);
              });
            }}
          >
            <FormError message={error} />
            <Field label={t("ph.books.typeName", { name: book.name })} htmlFor={`pb-reset-${book._id}`}>
              <Input id={`pb-reset-${book._id}`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </Field>
            <Button type="submit" variant="destructive" size="lg" className="w-full" disabled={!matches || pending}>
              {pending ? <Loader2 className="animate-spin" /> : <RotateCcw />} {t("ph.books.resetConfirm")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeleteBook({ book }: { book: PBook }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const matches = typed.trim().toLocaleLowerCase() === book.name.trim().toLocaleLowerCase();
  return (
    <>
      <Button variant="ghost" size="xs" className="text-destructive" onClick={() => setOpen(true)}>
        <Trash2 /> {t("ph.books.delete")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setTyped("");
            setError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="flex-row items-start gap-3">
            <IconChip tone="rose" className="mt-0.5">
              <Trash2 />
            </IconChip>
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle>{t("ph.books.deleteTitle", { name: book.name })}</DialogTitle>
              <DialogDescription>{t("ph.books.deleteDesc")} {book.shared && t("fam.deleteToo")}</DialogDescription>
            </div>
          </DialogHeader>
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!matches) return;
              start(async () => {
                const res = await apiMutate({ path: `/me/personal/books/${book._id}`, method: "DELETE", body: { confirmName: typed.trim() } });
                if (!res.ok) return setError(res.error);
                toast.success(t("ph.books.deleted", { name: book.name }));
                setOpen(false);
              });
            }}
          >
            <FormError message={error} />
            <Field label={t("ph.books.typeName", { name: book.name })} htmlFor={`pb-del-${book._id}`}>
              <Input id={`pb-del-${book._id}`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </Field>
            <Button type="submit" variant="destructive" size="lg" className="w-full" disabled={!matches || pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Trash2 />} {t("ph.books.deleteForever")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
