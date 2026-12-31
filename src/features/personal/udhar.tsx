"use client";

import { MoreMenu } from "@/components/app/more-menu";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, BellRing, CheckCircle2, ChevronRight, HandCoins, Pencil, Phone, Plus, Search, Trash2, UserPlus, Archive, ArchiveRestore } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { SectionTitle } from "@/components/app/bits";
import { Field, FormError } from "@/components/app/field";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { SubmitButton } from "@/components/app/form-bits";
import { ActionButton } from "@/components/app/action-button";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/app/native-select";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/core";
import { formatDate, formatINR } from "@/lib/format";
import { optionalRupees } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { TONE_CHIP, avatarTone } from "@/lib/tones";
import { Card } from "./server-bits";
import { walletName } from "./types";
import { udharBalance, udharTotals, type BookData, type RawUdhar } from "./offline/model";
import { localMutate } from "./offline/store";
import { OfflineGate, pushQuery } from "./offline/personal-offline";
import { useLocal } from "./offline/ui";

/**
 * Udhar: money lent to or borrowed from people, one khata page each — what was given, what came
 * back, and what is left. Outside the wallets (lending is not spending). Works offline, and the
 * statement goes to the person on WhatsApp in a tap.
 */

export function UdharPage() {
  return (
    <OfflineGate>
      <Udhar />
    </OfflineGate>
  );
}

function Udhar() {
  const sp = useSearchParams();
  const { book, today } = useLocal();
  const person = (book.udhar ?? []).find((u) => u._id === sp.get("p"));
  return person ? <PersonView u={person} today={today} /> : <ListView book={book} today={today} />;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** by date, then in the order they were noted */
const byDate = (u: RawUdhar) => [...u.lines].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

function Avatar({ name, className }: { name: string; className?: string }) {
  // each person keeps their own colour, so faces are told apart at a glance
  return <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full text-base font-extrabold", TONE_CHIP[avatarTone(name)], className)}>{initials(name) || "?"}</span>;
}

function BalanceText({ paise, t, className }: { paise: number; t: T; className?: string }) {
  if (paise === 0) return <span className={cn("text-sm font-semibold text-muted-foreground", className)}>{t("ph.ud.settled")}</span>;
  return (
    <span className={cn("text-right", className)}>
      <span className="block text-xs text-muted-foreground">{paise > 0 ? t("ph.ud.willGet") : t("ph.ud.willGive")}</span>
      <Money paise={Math.abs(paise)} className={cn("block text-lg font-extrabold", paise > 0 ? "text-[#0e6b4a]" : "text-destructive")} />
    </span>
  );
}

/* ------------------------------------------------------------------ the list */

function ListView({ book, today }: { book: BookData; today: string }) {
  const t = useT();
  const [q, setQ] = useState("");
  const all = book.udhar ?? [];
  const totals = udharTotals(all);
  const active = all.filter((u) => !u.isArchived);
  const hidden = all.filter((u) => u.isArchived);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return active
      .filter((u) => !s || u.name.toLowerCase().includes(s) || (u.phone ?? "").replace(/\D/g, "").includes(s.replace(/\D/g, "") || "~"))
      .map((u) => ({ u, bal: udharBalance(u), due: !!u.remindOn && u.remindOn <= today && udharBalance(u) !== 0 }))
      .sort((a, b) => Number(b.due) - Number(a.due) || Number(b.bal !== 0) - Number(a.bal !== 0) || b.u.updatedAt.localeCompare(a.u.updatedAt));
  }, [active, q, today]);
  return (
    <>
      <PageHeader title={t("ph.ud.title")} description={t("ph.ud.desc")} actions={<PersonDialog />} />
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-[20px] bg-emerald-500/10 p-4">
          <p className="flex items-center gap-1.5 text-[0.9375rem] font-semibold text-emerald-900">
            <ArrowDownLeft className="size-4" /> {t("ph.ud.totalGet")}
          </p>
          <Money paise={totals.getPaise} className="text-[1.625rem] font-extrabold text-[#0e6b4a]" />
          <p className="text-[13px] text-emerald-900/80">{t("ph.ud.fromN", { n: active.filter((u) => udharBalance(u) > 0).length })}</p>
        </div>
        <div className="rounded-[20px] bg-[#fbecea] p-4">
          <p className="flex items-center gap-1.5 text-[0.9375rem] font-semibold text-[#6e1f1f]">
            <ArrowUpRight className="size-4" /> {t("ph.ud.totalGive")}
          </p>
          <Money paise={totals.givePaise} className="text-[1.625rem] font-extrabold text-destructive" />
          <p className="text-[13px] text-[#7a3a3a]">{t("ph.ud.toN", { n: active.filter((u) => udharBalance(u) < 0).length })}</p>
        </div>
      </div>
      {active.length === 0 ? (
        <EmptyState icon={<HandCoins />} title={t("ph.ud.emptyTitle")} description={t("ph.ud.emptyDesc")} action={<PersonDialog />} />
      ) : (
        <>
          {active.length > 3 && (
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ph.ud.search")} aria-label={t("ph.ud.search")} className="h-[3.25rem] rounded-2xl pl-11 text-base" />
            </div>
          )}
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
            {shown.map(({ u, bal, due }) => {
              const last = byDate(u).at(-1);
              return (
                <li key={u._id}>
                  <Link href={`/personal/udhar?p=${u._id}`} className="flex min-h-[4.75rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 active:bg-muted">
                    <Avatar name={u.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[1.0625rem] font-bold">{u.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {due ? (
                          <span className="font-semibold text-amber-700 dark:text-amber-300">{bal > 0 ? t("ph.ud.askToday") : t("ph.ud.payToday")}</span>
                        ) : last ? (
                          formatDate(last.date)
                        ) : (
                          t("ph.ud.noEntries")
                        )}
                      </span>
                    </span>
                    <BalanceText paise={bal} t={t} />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">{t("ph.ud.outside")}</p>
        </>
      )}
      {hidden.length > 0 && (
        <section className="mt-6">
          <SectionTitle>{t("ph.ud.archived")}</SectionTitle>
          <ul className="flex flex-col gap-1">
            {hidden.map((u) => (
              <li key={u._id}>
                <Link href={`/personal/udhar?p=${u._id}`} className="flex items-center gap-3 rounded-xl px-1 py-1.5 opacity-70 hover:bg-muted/50">
                  <Avatar name={u.name} className="size-8 text-xs" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{u.name}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ one person */

function statement(t: T, u: RawUdhar, today: string) {
  const bal = udharBalance(u);
  const head = bal === 0 ? t("ph.ud.waSettled", { name: u.name }) : bal > 0 ? t("ph.ud.waGet", { name: u.name, amount: formatINR(bal), date: formatDate(today) }) : t("ph.ud.waGive", { name: u.name, amount: formatINR(-bal), date: formatDate(today) });
  const lines = byDate(u).slice(-15).map((l) => `${formatDate(l.date)} — ${l.type === "gave" ? t("ph.ud.waGave") : t("ph.ud.waGot")} ${formatINR(l.amountPaise)}${l.note ? ` (${l.note})` : ""}`);
  return [head, "", ...lines, "", t("ph.ud.waFoot")].join("\n");
}

function PersonView({ u, today }: { u: RawUdhar; today: string }) {
  const t = useT();
  const { book } = useLocal();
  const walletOf = (id: string | null | undefined) => (id ? book.wallets.find((w) => w._id === id) : undefined);
  const bal = udharBalance(u);
  // running balance, newest first
  const rows = useMemo(() => {
    const out: { l: RawUdhar["lines"][number]; run: number }[] = [];
    for (const l of byDate(u)) out.push({ l, run: (out.at(-1)?.run ?? 0) + (l.type === "gave" ? l.amountPaise : -l.amountPaise) });
    return out.reverse();
  }, [u]);
  return (
    <>
      <Link href="/personal/udhar" className="-mt-1 mb-1.5 inline-flex min-h-11 items-center gap-1 pr-3 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" /> {t("ph.ud.title")}
      </Link>
      <div className="mb-4 flex items-center gap-3">
        <Avatar name={u.name} className="size-12 text-base" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight">{u.name}</h1>
          {u.phone && (
            <a href={`tel:${u.phone.replace(/[^+0-9]/g, "")}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
              <Phone className="size-3.5" /> {u.phone}
            </a>
          )}
        </div>
      </div>

      <Card>
        <p className="text-xs text-muted-foreground">{bal === 0 ? t("ph.ud.allSettled") : bal > 0 ? t("ph.ud.heWillGive", { name: u.name }) : t("ph.ud.youWillGive", { name: u.name })}</p>
        <Money paise={Math.abs(bal)} className={cn("text-3xl font-extrabold", bal > 0 ? "text-success" : bal < 0 ? "text-destructive" : "")} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <LineDialog u={u} type="gave" today={today} />
          <LineDialog u={u} type="got" today={today} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <WhatsAppButton phone={u.phone} text={statement(t, u, today)} label={t("ph.ud.sendStatement")} />
          {bal !== 0 && <RemindOn u={u} today={today} />}
        </div>
      </Card>

      <section className="mt-5">
        <SectionTitle>{t("ph.ud.history")}</SectionTitle>
        {rows.length === 0 ? (
          <p className="rounded-2xl bg-muted/40 p-4 text-sm text-muted-foreground">{t("ph.ud.historyEmpty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-foreground/[0.06] rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
            {rows.map(({ l, run }) => (
              <li key={l._id} className="flex items-center gap-3 px-4 py-3">
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", l.type === "gave" ? "bg-rose-500/12 text-rose-600 dark:text-rose-300" : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-300")}>
                  {l.type === "gave" ? <ArrowUpRight className="size-4" /> : <ArrowDownLeft className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{l.type === "gave" ? t("ph.ud.gave") : t("ph.ud.got")}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatDate(l.date)}
                    {walletOf(l.walletId) ? ` · ${l.type === "gave" ? t("ph.ud.fromWallet", { wallet: walletName(t, walletOf(l.walletId)!) }) : t("ph.ud.intoWallet", { wallet: walletName(t, walletOf(l.walletId)!) })}` : ""}
                    {l.note ? ` · ${l.note}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <Money paise={l.amountPaise} className={cn("block text-sm font-bold", l.type === "gave" ? "text-destructive" : "text-success")} />
                  <span className="text-[11px] text-muted-foreground">{t("ph.ud.left", { amount: formatINR(Math.abs(run)) })}</span>
                </span>
                <ActionButton mutate={localMutate} path={`/me/personal/udhar/${u._id}/lines/${l._id}`} method="DELETE" size="xs" variant="ghost" className="size-8 px-0 text-muted-foreground" aria-label={t("ph.settings.remove")} successMessage={t("ph.settings.removed")} confirm={{ title: t("ph.ud.removeLine"), description: `${t("ph.ud.removeLineDesc", { amount: formatINR(l.amountPaise), date: formatDate(l.date) })}${walletOf(l.walletId) ? ` ${t("ph.ud.removeLineWallet", { wallet: walletName(t, walletOf(l.walletId)!) })}` : ""}`, destructive: true, confirmLabel: t("ph.settings.remove") }}>
                  <Trash2 />
                </ActionButton>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-5 flex flex-wrap gap-2">
        <PersonDialog item={u} />
        <MoreMenu
          items={[
            {
              key: "archive",
              label: u.isArchived ? t("ph.ud.unarchive") : t("ph.ud.archive"),
              icon: u.isArchived ? <ArchiveRestore /> : <Archive />,
              action: (<ActionButton mutate={localMutate} path={`/me/personal/udhar/${u._id}`} method="PATCH" body={{ isArchived: !u.isArchived }} successMessage={t("ph.settings.saved")}>
          {u.isArchived ? t("ph.ud.unarchive") : t("ph.ud.archive")}
        </ActionButton>),
            },
            {
              key: "remove",
              label: t("ph.settings.remove"),
              icon: <Trash2 />,
              destructive: true,
              action: (<ActionButton mutate={localMutate} path={`/me/personal/udhar/${u._id}`} method="DELETE" className="text-destructive" redirectTo="/personal/udhar" successMessage={t("ph.settings.removed")} confirm={{ title: t("ph.ud.removeTitle", { name: u.name }), description: t("ph.ud.removeDesc"), destructive: true, confirmLabel: t("ph.settings.remove") }}>
          {t("ph.settings.remove")}
        </ActionButton>),
            },
          ]}
        />
      </div>
    </>
  );
}

function RemindOn({ u, today }: { u: RawUdhar; today: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const set = (remindOn: string | null) =>
    start(async () => {
      const res = await localMutate({ path: `/me/personal/udhar/${u._id}`, method: "PATCH", body: { remindOn } });
      if (!res.ok) toast.error(res.error);
    });
  return (
    <label className={cn("inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs ring-1 ring-foreground/10", u.remindOn && u.remindOn <= today ? "bg-amber-500/12 font-semibold text-amber-800 dark:text-amber-300" : "text-muted-foreground")}>
      <BellRing className="size-3.5" />
      {udharBalance(u) > 0 ? t("ph.ud.askOn") : t("ph.ud.payOn")}
      <input type="date" value={u.remindOn ?? ""} min={today} disabled={pending} onChange={(e) => set(e.target.value || null)} className="bg-transparent text-xs font-semibold text-foreground outline-none" aria-label={t("ph.ud.askOn")} />
    </label>
  );
}

/* ------------------------------------------------------------------ dialogs */

function LineDialog({ u, type, today }: { u: RawUdhar; type: "gave" | "got"; today: string }) {
  const t = useT();
  const gave = type === "gave";
  return (
    <FormDialog
      trigger={gave ? <><ArrowUpRight /> {t("ph.ud.iGave")}</> : <><ArrowDownLeft /> {t("ph.ud.iGot")}</>}
      triggerVariant="outline"
      triggerClassName={cn("h-11 w-full font-semibold", gave ? "text-destructive" : "text-success")}
      title={gave ? t("ph.ud.gaveTitle", { name: u.name }) : t("ph.ud.gotTitle", { name: u.name })}
      description={gave ? t("ph.ud.gaveDesc") : t("ph.ud.gotDesc")}
      icon={gave ? <ArrowUpRight /> : <ArrowDownLeft />}
      tone={gave ? "rose" : "emerald"}
      openParam={type}
    >
      <LineForm u={u} type={type} today={today} />
    </FormDialog>
  );
}

function LineForm({ u, type, today }: { u: RawUdhar; type: "gave" | "got"; today: string }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const { book } = useLocal();
  const wallets = book.wallets.filter((w) => !w.isArchived);
  const [walletId, setWalletId] = useState(wallets.find((w) => w.isDefault)?._id ?? wallets[0]?._id ?? "");
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const a = optionalRupees.safeParse(amount);
        if (!a.success || !a.data) return setError(t("phOff.msg.vAmount"));
        start(async () => {
          const res = await localMutate({ path: `/me/personal/udhar/${u._id}/lines`, body: { type, amount: a.data, date, note: note.trim() || null, walletId: walletId || null } });
          if (!res.ok) return setError(res.error);
          toast.success(t("ph.settings.saved"));
          close();
        });
      }}
    >
      <FormError message={error} />
      <Field label={t("ph.ud.amount")} htmlFor="ud-amt">
        <Input id="ud-amt" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 text-xl font-bold" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("ph.ud.date")} htmlFor="ud-date">
          <Input id="ud-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t("ph.ud.note")} htmlFor="ud-note">
          <Input id="ud-note" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("ph.ud.notePh")} />
        </Field>
      </div>
      <Field label={type === "gave" ? t("ph.ud.paidFrom") : t("ph.ud.receivedIn")} htmlFor="ud-wallet" hint={walletId ? (type === "gave" ? t("ph.ud.walletHintGave") : t("ph.ud.walletHintGot")) : t("ph.ud.walletHintNone")}>
        <NativeSelect id="ud-wallet" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
          {wallets.map((w) => (
            <option key={w._id} value={w._id}>
              {walletName(t, w)}
            </option>
          ))}
          <option value="">{t("ph.ud.noWallet")}</option>
        </NativeSelect>
      </Field>
      <SubmitButton pending={pending} icon={<CheckCircle2 />}>
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}

function PersonDialog({ item }: { item?: RawUdhar }) {
  const t = useT();
  return (
    <FormDialog
      trigger={item ? <><Pencil /> {t("ph.ud.edit")}</> : <><UserPlus /> {t("ph.ud.add")}</>}
      triggerVariant={item ? "outline" : "default"}
      triggerSize={item ? "sm" : "lg"}
      title={item ? t("ph.ud.edit") : t("ph.ud.add")}
      description={t("ph.ud.personDesc")}
      icon={<UserPlus />}
      tone="violet"
      openParam={item ? "edit" : "new"}
    >
      <PersonForm item={item} />
    </FormDialog>
  );
}

function PersonForm({ item }: { item?: RawUdhar }) {
  const t = useT();
  const close = useDialogClose();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [phone, setPhone] = useState(item?.phone ?? "");
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setError(t("ph.settings.vName"));
        start(async () => {
          const body = { name: name.trim(), phone: phone.trim() || null };
          const res = await localMutate(item ? { path: `/me/personal/udhar/${item._id}`, method: "PATCH", body } : { path: "/me/personal/udhar", body });
          if (!res.ok) return setError(res.error);
          close();
          const id = (res.data as { item?: { _id: string } })?.item?._id;
          if (!item && id) pushQuery({ p: id });
        });
      }}
    >
      <FormError message={error} />
      <Field label={t("ph.settings.name")} htmlFor="ud-name">
        <Input id="ud-name" maxLength={60} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("ph.ud.namePh")} />
      </Field>
      <Field label={t("ph.ud.phone")} htmlFor="ud-phone" hint={t("ph.ud.phoneHint")}>
        <Input id="ud-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98250 12345" />
      </Field>
      <SubmitButton pending={pending} icon={item ? <CheckCircle2 /> : <Plus />}>
        {item ? t("common.save") : t("ph.ud.add")}
      </SubmitButton>
    </form>
  );
}
