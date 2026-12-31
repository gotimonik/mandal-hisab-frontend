"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronRight, Eye, House, Link2, Loader2, Lock, LogOut, PencilLine, RefreshCw, UserMinus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/app/money";
import { ProgressBar, SectionTitle } from "@/components/app/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ShareButton } from "@/components/app/share-button";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { apiMutate } from "@/lib/api-client";
import { useLang, useT } from "@/i18n/client";
import { monthName } from "@/i18n/core";
import { formatDate, todayISO } from "@/lib/format";
import { Card } from "./server-bits";
import { isJoined, spentByPerson, type Family } from "./family-rules";
import { monthRange, type BookData } from "./offline/model";
import type { PBook } from "./offline/local";
import { OfflineGate } from "./offline/personal-offline";
import { isGuest, localMutate, switchBook, syncPersonal, usePersonalStore } from "./offline/store";

/**
 * Family book: one Personal Hisab book the whole home writes in. This page makes one, invites
 * people, and shows who spent how much. Inviting, removing and leaving need the internet; the
 * hisab itself works offline like any other book.
 */
export function FamilyPage() {
  return (
    <OfflineGate>
      <FamilyBook />
    </OfflineGate>
  );
}

function FamilyBook() {
  const t = useT();
  const s = usePersonalStore();
  const book = s.book!;
  return (
    <>
      <PageHeader title={t("fam.title")} description={t("fam.desc")} />
      {book.family ? <Shared book={book} family={book.family} /> : <Start book={book} />}
    </>
  );
}

/** Make a link for a book, then show the book: used for a new one and one already kept. */
function useShare() {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const share = (find: () => Promise<PBook | null>) => {
    setError(null);
    if (navigator.onLine === false) return setError(t("fam.offline"));
    start(async () => {
      const b = await find();
      if (!b) return;
      // the book itself first (it may have been made just now, on this phone)
      await syncPersonal();
      const r = await apiMutate({ path: `/me/personal/books/${b._id}/invite`, body: {} });
      if (!r.ok) return setError(r.error);
      await switchBook(b._id);
      await syncPersonal();
      toast.success(t("fam.made", { book: b.name }));
      window.scrollTo({ top: 0 });
    });
  };
  return { share, pending, error, setError };
}

/** Not in a family book now: what it is, and making one. */
function Start({ book }: { book: BookData }) {
  const t = useT();
  const s = usePersonalStore();
  const [name, setName] = useState(() => t("fam.namePh"));
  const { share, pending, error, setError } = useShare();
  const family = (s.books?.books ?? []).filter((b) => b.shared);
  const guest = isGuest();
  return (
    <div className="flex flex-col gap-4">
      {family.length > 0 && (
        <Card>
          <SectionTitle>{t("fam.yours")}</SectionTitle>
          <ul className="divide-y divide-border">
            {family.map((b) => (
              <li key={b._id}>
                <button type="button" onClick={() => void switchBook(b._id)} className="flex min-h-14 w-full items-center gap-3 text-left active:opacity-70">
                  <House className="size-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{b.name}</span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <h2 className="text-lg font-extrabold">{t("fam.make")}</h2>
        <ul className="my-4 flex flex-col gap-3 text-[0.9375rem] [&_li]:flex [&_li]:items-start [&_li]:gap-3 [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-primary">
          <li><PencilLine /> {t("fam.how1")}</li>
          <li><Eye /> {t("fam.how2")}</li>
          <li><Lock /> {t("fam.how3")}</li>
        </ul>
        {guest ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{t("fam.account")}</p>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/register?next=/personal/family" className={buttonVariants({ size: "lg" })}>{t("fam.createAccount")}</Link>
              <Link href="/login?next=/personal/family" className={buttonVariants({ size: "lg", variant: "outline" })}>{t("fam.signIn")}</Link>
            </div>
          </div>
        ) : (
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return setError(t("ph.books.vName"));
              share(async () => {
                const r = await localMutate<{ book: PBook }>({ path: "/me/personal/books", body: { name: name.trim() } });
                if (!r.ok) setError(r.error);
                return r.ok ? r.data.book : null;
              });
            }}
          >
            <FormError message={error} />
            <Field label={t("fam.nameLabel")} htmlFor="fam-name">
              <Input id="fam-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <House />} {t("fam.makeBtn")}
            </Button>
          </form>
        )}
      </Card>
      {!guest && !book.isMain && (
        <Card>
          <SectionTitle>{t("fam.orShare")}</SectionTitle>
          <p className="mb-3 text-sm text-muted-foreground">{t("fam.shareWarn", { book: book.name })}</p>
          <Button variant="outline" size="lg" className="w-full" disabled={pending} onClick={() => share(async () => ({ _id: book.bookId, name: book.name, isMain: false }))}>
            {t("fam.share", { book: book.name })}
          </Button>
        </Card>
      )}
    </div>
  );
}

function Shared({ book, family }: { book: BookData; family: Family }) {
  const t = useT();
  const lang = useLang();
  const s = usePersonalStore();
  const me = s.user!;
  const joined = isJoined(family, me);
  const month = todayISO().slice(0, 7);
  const { start: from, end: to } = monthRange(month);
  const rows = spentByPerson(s.entries, family, from, to);
  const total = rows.reduce((a, r) => a + r.paise, 0);
  const owner = family.people.find((p) => p._id === family.ownerId)?.name ?? "";
  const [removing, setRemoving] = useState<{ _id: string; name: string } | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="text-sm font-semibold text-muted-foreground">
          {book.name} · {t("fam.spentIn", { month: monthName(lang, month) })}
        </p>
        <Money paise={total} short className="mb-4 block text-3xl leading-tight font-extrabold" />
        <ul className="flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/personal/entries?by=${r.id}&from=${from}&to=${to}`} className="-mx-2 block rounded-xl px-2 py-2 active:bg-muted">
                <span className="mb-1.5 flex items-center justify-between gap-3 text-[0.9375rem]">
                  <span className="min-w-0 truncate font-semibold">{r.id === me ? t("fam.you") : r.name || t("fam.gone")}</span>
                  <Money paise={r.paise} short className="shrink-0 font-bold" />
                </span>
                <ProgressBar value={total ? (r.paise / total) * 100 : 0} className="h-2" label={r.name} />
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-muted-foreground">{total > 0 ? t("fam.tapPerson") : t("fam.nothing")}</p>
      </Card>

      {!joined && <Invite book={book} family={family} />}

      <Card>
        <SectionTitle>{t("fam.people")}</SectionTitle>
        <ul className="divide-y divide-border">
          {family.people.map((p) => (
            <li key={p._id} className="flex min-h-14 items-center gap-3 py-1.5">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-bold text-primary">{[...p.name.trim()][0]?.toUpperCase() ?? "?"}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {p.name} {p._id === me && <span className="font-normal text-muted-foreground">({t("fam.you")})</span>}
                </span>
                {p._id === family.ownerId && <span className="block text-[13px] text-muted-foreground">{t("fam.owner")}</span>}
              </span>
              {!joined && p._id !== me && (
                <Button variant="ghost" className="text-destructive" onClick={() => setRemoving(p)}>
                  <UserMinus /> {t("fam.remove")}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {joined && <p className="mt-3 text-sm text-muted-foreground">{t("fam.rules", { name: owner })}</p>}
        {joined && (
          <Button variant="outline" size="lg" className="mt-3 w-full text-destructive" onClick={() => setRemoving({ _id: me, name: "" })}>
            <LogOut /> {t("fam.leave")}
          </Button>
        )}
      </Card>
      <RemoveDialog who={removing} me={me} book={book} onClose={() => setRemoving(null)} />
    </div>
  );
}

/** The link, and ways to send it (the owner only). */
function Invite({ book, family }: { book: BookData; family: Family }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const invite = family.invite && new Date(family.invite.expiresAt).getTime() > new Date().getTime() ? family.invite : null;
  const full = family.people.length >= family.max;
  const run = (method: "POST" | "DELETE", body?: { renew?: boolean }, done?: string) => {
    setError(null);
    if (navigator.onLine === false) return setError(t("fam.offline"));
    start(async () => {
      const r = await apiMutate({ path: `/me/personal/books/${book.bookId}/invite`, method, body });
      if (!r.ok) return setError(r.error);
      await syncPersonal();
      if (done) toast.success(done);
    });
  };
  const path = `/invite/family?code=${invite?.code}`;
  const text = t("fam.text", { name: book.person, book: book.name });
  return (
    <Card>
      <SectionTitle>{t("fam.invite")}</SectionTitle>
      <FormError message={error} />
      {full ? (
        <p className="text-sm text-muted-foreground">{t("fam.full", { n: family.max })}</p>
      ) : invite ? (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {t("fam.inviteDesc")} {t("fam.until", { date: formatDate(invite.expiresAt) })}
          </p>
          <div className="flex flex-col gap-2 [&>*]:h-12 [&>*]:w-full [&>*]:text-[0.9375rem]">
            <WhatsAppButton text={`${text}\n${window.location.origin}${path}`} label={t("fam.whatsapp")} size="default" />
            <ShareButton title={t("fresh.family")} text={text} path={path} label={t("fam.other")} />
          </div>
          <div className="mt-2 -mb-1.5 flex flex-wrap justify-between gap-1">
            <Button variant="ghost" disabled={pending} onClick={() => run("POST", { renew: true }, t("fam.renewed"))}>
              {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t("fam.newLink")}
            </Button>
            <Button variant="ghost" className="text-destructive" disabled={pending} onClick={() => run("DELETE", undefined, t("fam.stopped"))}>
              {t("fam.stop")}
            </Button>
          </div>
        </>
      ) : (
        <Button size="lg" className="w-full" disabled={pending} onClick={() => run("POST", {})}>
          {pending ? <Loader2 className="animate-spin" /> : <Link2 />} {t("fam.makeLink")}
        </Button>
      )}
    </Card>
  );
}

/** Remove someone, or leave (when it is the person themself). */
function RemoveDialog({ who, me, book, onClose }: { who: { _id: string; name: string } | null; me: string; book: BookData; onClose: () => void }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const leaving = who?._id === me;
  return (
    <Dialog
      open={!!who}
      onOpenChange={(o) => {
        if (o) return;
        setError(null);
        onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{leaving ? t("fam.leaveTitle", { book: book.name }) : t("fam.removeTitle", { name: who?.name ?? "" })}</DialogTitle>
          <DialogDescription>{t(leaving ? "fam.leaveDesc" : "fam.removeDesc")}</DialogDescription>
        </DialogHeader>
        <FormError message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (!who) return;
              if (navigator.onLine === false) return setError(t("fam.offline"));
              start(async () => {
                // what was added on this phone goes first: after leaving it couldn't
                if (leaving) await syncPersonal();
                const r = await apiMutate({ path: `/me/personal/books/${book.bookId}/members/${who._id}`, method: "DELETE" });
                if (!r.ok) return setError(r.error);
                await syncPersonal();
                toast.success(leaving ? t("fam.left", { book: book.name }) : t("fam.removed", { name: who.name }));
                onClose();
              });
            }}
          >
            {pending && <Loader2 className="animate-spin" />} {t(leaving ? "fam.leave" : "fam.remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** On the home page of a family book: this month's spending by person. */
export function FamilySpent() {
  const t = useT();
  const s = usePersonalStore();
  const family = s.book?.family;
  if (!family) return null;
  const { start, end } = monthRange(todayISO().slice(0, 7));
  const rows = spentByPerson(s.entries, family, start, end).slice(0, 4);
  return (
    <Link href="/personal/family" className="mb-3 block rounded-[20px] bg-card p-4 ring-1 ring-border active:bg-muted">
      <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <span className="flex-1">{t("fam.spentCard")}</span>
        <ChevronRight className="size-5 shrink-0" />
      </span>
      <span className="grid gap-1.5">
        {rows.map((r) => (
          <span key={r.id} className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
            <span className="min-w-0 truncate">{r.id === s.user ? t("fam.you") : r.name || t("fam.gone")}</span>
            <Money paise={r.paise} short className="shrink-0 font-bold" />
          </span>
        ))}
      </span>
    </Link>
  );
}
