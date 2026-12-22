"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookUser, CheckCircle2, ClipboardPaste, Contact, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/app/field";
import { FormNote } from "@/components/app/form-bits";
import { FormDialog, useDialogClose } from "@/components/app/form-dialog";
import { MemberAvatar } from "@/components/app/bits";
import { apiMutate } from "@/app/actions/api";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

export interface ContactRow {
  _id: string;
  membershipNumber: string;
  name: string;
  nameEnglish?: string | null;
  phone?: string | null;
  email?: string | null;
}

type Picked = { name: string; phone: string };

/* --- matching a contact's name to a member ("Ramesh Patel" ~ "Rameshbhai Patel") */
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !["bhai", "ben", "behen", "kaka", "mr", "mrs", "shri"].includes(w));
const close = (a: string, b: string) => {
  const n = Math.min(a.length, b.length);
  return n >= 3 ? a.slice(0, Math.max(3, n - 1)) === b.slice(0, Math.max(3, n - 1)) : a === b;
};
/** the member a contact's name points to, only when exactly one member is the best fit */
export function matchMember(name: string, rows: ContactRow[]): ContactRow | null {
  const said = words(name);
  if (!said.length) return null;
  const scored = rows
    .map((r) => {
      const own = words(`${r.name} ${r.nameEnglish ?? ""}`);
      return { r, score: said.filter((w) => own.some((o) => close(w, o))).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length || (scored[1] && scored[1].score === scored[0].score)) return null;
  return scored[0].r;
}

/** "+91 98765-43210" → "98765 43210" (Indian numbers); others stay as typed */
export function tidyPhone(v: string) {
  let d = v.replace(/[^\d+]/g, "");
  if (d.startsWith("+91")) d = d.slice(3);
  else if (d.startsWith("0091")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (/^\d{10}$/.test(d)) return `${d.slice(0, 5)} ${d.slice(5)}`;
  return v.trim();
}

/** "Name, 98765 43210" / "Name - 9876543210" / "9876543210 Name" per line → contacts */
export function readContactList(text: string): Picked[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /(\+?\d[\d\s()-]{6,18}\d)/.exec(l);
      if (!m) return null;
      const name = l.replace(m[1], "").replace(/[,;:\t|=-]+/g, " ").trim();
      return name ? { name, phone: tidyPhone(m[1]) } : null;
    })
    .filter((x): x is Picked => !!x);
}

/* --- the phone's own contact list (Chrome on Android; not in every browser or app) */
interface ContactsManager {
  select(props: string[], opts?: { multiple?: boolean }): Promise<{ name?: string[]; tel?: string[] }[]>;
}
const contactsApi = () => (typeof navigator !== "undefined" && "contacts" in navigator ? (navigator as unknown as { contacts: ContactsManager }).contacts : null);
async function pickContacts(multiple: boolean): Promise<Picked[]> {
  const api = contactsApi();
  if (!api) return [];
  const got = await api.select(["name", "tel"], { multiple });
  return got.filter((c) => c.tel?.[0]).map((c) => ({ name: c.name?.[0] ?? "", phone: tidyPhone(c.tel![0]) }));
}

function PasteList({ onRead }: { onRead: (list: Picked[]) => void }) {
  const t = useT();
  const close = useDialogClose();
  const [text, setText] = useState("");
  const list = useMemo(() => readContactList(text), [text]);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <FormNote>{t("contacts.pasteHelp")}</FormNote>
      <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Ramesh Patel, 98765 43210\nKiran Shah - 9123456789"} className="font-mono text-xs" />
      <Button
        disabled={!list.length}
        onClick={() => {
          onRead(list);
          close();
        }}
      >
        <ClipboardPaste /> {t("contacts.useN", { n: list.length })}
      </Button>
    </div>
  );
}

/**
 * Every member's phone number (and email) on one page: type them in, pick them from the phone's
 * contacts, or paste a list — then save all at once. Only the rows that changed are sent.
 */
export function ContactsForm({ orgId, rows }: { orgId: string; rows: ContactRow[] }) {
  const t = useT();
  const router = useRouter();
  const [phones, setPhones] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r._id, r.phone ?? ""])));
  const [emails, setEmails] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r._id, r.email ?? ""])));
  const [onlyMissing, setOnlyMissing] = useState(() => rows.some((r) => !r.phone));
  const [showEmail, setShowEmail] = useState(false);
  const [q, setQ] = useState("");
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [unmatched, setUnmatched] = useState<Picked[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canPick = !!contactsApi();

  const changed = rows.filter((r) => (phones[r._id] ?? "").trim() !== (r.phone ?? "") || (emails[r._id] ?? "").trim() !== (r.email ?? ""));
  const missing = rows.filter((r) => !(phones[r._id] ?? "").trim()).length;
  const shown = rows.filter((r) => (!onlyMissing || !r.phone || changed.includes(r)) && (!q.trim() || `${r.name} ${r.nameEnglish ?? ""} ${r.membershipNumber} ${phones[r._id]}`.toLowerCase().includes(q.trim().toLowerCase())));

  /** put picked / pasted contacts on the members they match; the rest are listed to place by hand */
  const place = (list: Picked[]) => {
    const left: Picked[] = [];
    let n = 0;
    const next = { ...phones };
    for (const c of list) {
      const m = matchMember(c.name, rows);
      if (m) {
        next[m._id] = c.phone;
        n++;
      } else left.push(c);
    }
    setPhones(next);
    setUnmatched(left);
    toast.success(t("contacts.placed", { n, left: left.length }));
  };

  const save = () =>
    start(async () => {
      setError(null);
      setRowErrors({});
      const r = await apiMutate<{ saved: number; errors: { memberId: string; field: string; message: string }[] }>({
        path: `/orgs/${orgId}/members/contacts`,
        body: { items: changed.map((m) => ({ memberId: m._id, phone: (phones[m._id] ?? "").trim(), email: (emails[m._id] ?? "").trim() })) },
      });
      if (!r.ok) return setError(r.error);
      if (r.data.errors.length) {
        setRowErrors(Object.fromEntries(r.data.errors.map((e) => [e.memberId, e.message])));
        setOnlyMissing(false);
        return setError(t("contacts.fixRed", { n: r.data.errors.length }));
      }
      toast.success(t("contacts.saved", { n: r.data.saved }));
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06]">
        <p className="min-w-0 flex-1 text-sm">
          <b>{missing ? t("contacts.missingN", { n: missing, total: rows.length }) : t("contacts.allHave")}</b>
          <span className="block text-xs text-muted-foreground">{t("contacts.why")}</span>
        </p>
        {canPick && (
          <Button variant="outline" size="sm" onClick={async () => place(await pickContacts(true))}>
            <BookUser /> {t("contacts.pickMany")}
          </Button>
        )}
        <FormDialog trigger={<><ClipboardPaste /> {t("contacts.paste")}</>} triggerVariant="outline" triggerSize="sm" title={t("contacts.pasteTitle")} icon={<ClipboardPaste />} tone="sky">
          <PasteList onRead={place} />
        </FormDialog>
      </section>

      {unmatched.length > 0 && (
        <section className="rounded-2xl bg-amber-500/8 p-3 text-sm ring-1 ring-amber-500/20">
          <p className="mb-2 font-semibold">{t("contacts.notMatched", { n: unmatched.length })}</p>
          <ul className="flex flex-col gap-2">
            {unmatched.map((c, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">
                  {c.name} · <span className="tabular-nums">{c.phone}</span>
                </span>
                <select
                  aria-label={t("contacts.whichMember", { name: c.name })}
                  className="h-9 rounded-lg border bg-card px-2 text-sm"
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setPhones((p) => ({ ...p, [e.target.value]: c.phone }));
                    setUnmatched((u) => u.filter((_, k) => k !== i));
                  }}
                >
                  <option value="">{t("contacts.chooseMember")}</option>
                  {rows.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} ({r.membershipNumber})
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("contacts.search")} aria-label={t("contacts.search")} className="pl-9" />
        </div>
        <Button size="sm" variant={onlyMissing ? "default" : "outline"} onClick={() => setOnlyMissing((v) => !v)}>
          {t("contacts.onlyMissing")}
        </Button>
        <Button size="sm" variant={showEmail ? "default" : "outline"} onClick={() => setShowEmail((v) => !v)}>
          {t("contacts.emails")}
        </Button>
      </div>

      <ul className="flex flex-col gap-2">
        {shown.length === 0 && <li className="rounded-2xl bg-emerald-500/10 p-6 text-center text-sm text-emerald-800 ring-1 ring-emerald-500/20 dark:text-emerald-200">{t("contacts.noneLeft")}</li>}
        {shown.map((r) => {
          const err = rowErrors[r._id];
          const dirty = changed.includes(r);
          return (
            <li key={r._id} className={cn("flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3 shadow-card ring-1 ring-foreground/[0.06]", dirty && "ring-primary/40", err && "ring-2 ring-rose-500/40")}>
              <MemberAvatar name={r.name} />
              <span className="min-w-0 flex-1 basis-40">
                <b className="block truncate">{r.name}</b>
                <span className="text-xs text-muted-foreground">{r.membershipNumber}</span>
              </span>
              <div className="flex basis-full items-center gap-1.5 sm:basis-56">
                <Input type="tel" inputMode="tel" autoComplete="off" aria-label={t("contacts.phoneOf", { name: r.name })} placeholder={t("contacts.phonePh")} value={phones[r._id] ?? ""} onChange={(e) => setPhones((p) => ({ ...p, [r._id]: e.target.value }))} aria-invalid={!!err} />
                {canPick && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("contacts.pickFor", { name: r.name })}
                    onClick={async () => {
                      const [c] = await pickContacts(false);
                      if (c) setPhones((p) => ({ ...p, [r._id]: c.phone }));
                    }}
                  >
                    <Contact />
                  </Button>
                )}
              </div>
              {showEmail && <Input type="email" className="basis-full sm:basis-56" aria-label={t("contacts.emailOf", { name: r.name })} placeholder={t("contacts.emailPh")} value={emails[r._id] ?? ""} onChange={(e) => setEmails((x) => ({ ...x, [r._id]: e.target.value }))} />}
              {err && <p className="basis-full text-xs text-destructive">{err}</p>}
            </li>
          );
        })}
      </ul>

      {/* always reachable: save stays in sight, above the app's bottom menu (shown below lg) */}
      <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur lg:bottom-4">
        <FormError message={error} />
        <div className={cn("flex items-center gap-3", error && "mt-2")}>
          <span className="min-w-0 flex-1 text-sm text-muted-foreground">{changed.length ? t("contacts.changedN", { n: changed.length }) : t("contacts.nothingChanged")}</span>
          <Button size="lg" disabled={pending || !changed.length} onClick={save}>
            {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {t("contacts.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
