"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import { CheckCircle2, CloudOff, Loader2, RefreshCw, Smartphone, TriangleAlert, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/app/money";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { useLang, useT } from "@/i18n/client";
import type { Key, T } from "@/i18n/core";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { categoryName, mandalLabel, walletName } from "../types";
import type { Book } from "../entry-dialog";
import { BottomBar } from "../personal-nav";
import type { AccountUser } from "@/components/app/account-menu";
import { lookup, toPEntry } from "./model";
import { GUEST, dismissOp, onGuestClaimed, onServerChanged, openAskedBook, setOnline, setTranslator, startPersonalOffline, syncPersonal, usePersonalStore, type Op } from "./store";

// (a new name when what is kept changes, so every device keeps it again straight away)
const WARMED = "mh-sw-warmed-3";

/** Change the page's query string without asking the server (works offline; useSearchParams follows it). */
export function pushQuery(changes: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

/** The current book's wallets and categories from this device's copy (for the entry forms). */
export function useLocalBook(): Book {
  const s = usePersonalStore();
  return useMemo(() => ({ wallets: s.book?.wallets ?? [], categories: s.book?.categories ?? [] }), [s.book]);
}

/** The phone bottom bar with this device's copy of the book (its "＋ add" works offline). */
export function LocalBottomBar({ user }: { user?: AccountUser }) {
  return <BottomBar book={useLocalBook()} user={user} />;
}

/** Shows its children once this device has a copy of the book; until then a skeleton (or why it couldn't load). */
export function OfflineGate({ children }: { children: ReactNode }) {
  const t = useT();
  const s = usePersonalStore();
  if (s.ready && s.book) return <>{children}</>;
  // never loaded on this device and no internet now, or the server said no
  if ((s.failed && !s.syncing) || (!s.online && !s.syncing))
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-card p-8 text-center shadow-card ring-1 ring-foreground/[0.06]">
        <CloudOff className="size-8 text-muted-foreground" />
        <p className="text-sm">{s.online ? s.failed : s.books ? t("phOff.bookNotReady") : t("phOff.loadFailed")}</p>
        <Button variant="outline" size="sm" onClick={() => void syncPersonal()}>
          <RefreshCw /> {t("phOff.retry")}
        </Button>
      </div>
    );
  return <PageSkeleton />;
}

/** What a request (anything but an entry) is, for the list: "New wallet · Paytm". */
function reqLabel(t: T, op: Op) {
  const { path, method } = op.req!;
  const [, what, , action] = /^\/me\/personal\/([a-z]+)(\/[a-f0-9]{24})?(?:\/([a-z]+))?$/.exec(path) ?? [];
  const pick = (n: Key, e: Key, d: Key) => t(method === "POST" ? n : method === "PATCH" ? e : d);
  const label =
    what === "wallets" ? pick("phOff.req.walletNew", "phOff.req.walletEdit", "phOff.req.walletDel")
    : what === "categories" ? pick("phOff.req.catNew", "phOff.req.catEdit", "phOff.req.catDel")
    : what === "books" ? pick("phOff.req.bookNew", "phOff.req.bookEdit", "phOff.req.bookDel")
    : what === "bills" ? t("phOff.req.bill")
    : what === "reminders" ? (action === "paid" ? t("phOff.req.remPaid") : action === "later" ? t("phOff.req.remLater") : action === "skip" ? t("phOff.req.remSkip") : pick("phOff.req.remNew", "phOff.req.remEdit", "phOff.req.remDel"))
    : t("phOff.req.settings");
  return [label, op.title].filter(Boolean).join(" · ");
}

/** "New · Food & dining · 12 Dec" for one waiting / refused change. */
function opLine(t: T, op: Op, s: ReturnType<typeof usePersonalStore>) {
  if (op.kind === "req" || !op.entry) return reqLabel(t, op);
  const kind = op.kind === "create" ? t("phOff.kindCreate") : op.kind === "delete" ? t("phOff.kindDelete") : t("phOff.kindUpdate");
  if (!s.book || op.bookId !== s.bookId) return [kind, t("phOff.otherBook"), formatDate(op.entry.date)].join(" · ");
  const e = toPEntry(op.entry, lookup(s.book));
  const what = e.mandal ? mandalLabel(t, e.mandal) : e.type === "transfer" ? t("ph.entry.transferLine", { from: walletName(t, e.wallet), to: walletName(t, e.toWallet) }) : categoryName(t, e.category);
  return [kind, what, formatDate(e.date)].join(" · ");
}

/**
 * Keeps Personal Hisab's copy on this device in step with the server: loads it at once, syncs
 * when the page opens, when the internet comes back, when the app comes to the front, after each
 * change and every minute. Shows a small button while offline or while changes wait to be sent,
 * which opens the list (and any change the server didn't accept).
 */
export function PersonalOffline({ guest = false }: { guest?: boolean }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const s = usePersonalStore();
  const [open, setOpen] = useState(false);

  // messages for changes this device refuses, in the person's language
  useEffect(() => setTranslator((k) => (k === "guestBook" ? t("phGuest.bookName") : t(`phOff.msg.${k}` as Key))), [t]);

  // the hisab made on this phone without an account has moved into the account
  useEffect(
    () =>
      onGuestClaimed(({ book }) => {
        toast.success(book ? t("phGuest.claimedBook", { name: book }) : t("phGuest.claimedMain"), { duration: 8000 });
      }),
    [t],
  );

  useEffect(() => {
    startPersonalOffline({ guest });
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    const front = () => document.visibilityState === "visible" && void syncPersonal();
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    document.addEventListener("visibilitychange", front);
    const id = window.setInterval(() => void syncPersonal(), 60_000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", front);
      window.clearInterval(id);
    };
  }, [guest]);

  // the service worker (public/sw.js) keeps every Personal Hisab screen, so pages open with no internet too
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  const firstWallet = s.book?.wallets[0]?._id;
  const firstCategory = s.book?.categories[0]?._id;
  useEffect(() => {
    if (!s.online || !s.ready || !("serviceWorker" in navigator)) return;
    let last = 0;
    try {
      last = Number(window.localStorage.getItem(WARMED)) || 0;
    } catch {
      /* private mode */
    }
    if (Date.now() - last < 6 * 3_600_000) return;
    void navigator.serviceWorker.ready.then((reg) => {
      const urls = ["/personal", "/personal/entries", "/personal/wallets", "/personal/categories", "/personal/budgets", "/personal/report", "/personal/passbook", "/personal/reminders", "/personal/household", "/personal/udhar", "/personal/occasions", "/personal/loans", "/personal/books", "/personal/goals", "/personal/year", "/personal/week", "/personal/spend", "/personal/family", "/personal/tools", "/personal/shared", ...(firstWallet ? [`/personal/wallets/${firstWallet}`] : []), ...(firstCategory ? [`/personal/categories/${firstCategory}`] : [])];
      reg.active?.postMessage({ type: "warm", urls });
      // the bill reader for this phone and language, so bills are read offline too (~7 MB, once)
      void import("../bill-ocr").then((m) => m.ocrFilesFor(lang)).then((urls) => reg.active?.postMessage({ type: "warm-ocr", urls })).catch(() => {});
      // and every screen as drawn without an account: any screen this device never kept still opens offline
      reg.active?.postMessage({ type: "warm-guest", urls: urls.filter((u) => !/\/[a-f0-9]{24}$/.test(u)) });
      try {
        window.localStorage.setItem(WARMED, String(Date.now()));
      } catch {
        /* private mode */
      }
      // code that loads only when it's needed (app lock, haptics, sharing a file): load it once now so it's kept too
      void Promise.allSettled([import("modern-screenshot"), import("../local-reminders"), import("@capacitor/preferences"), import("@capacitor/haptics"), import("@capacitor/filesystem"), import("@capacitor/share")]);
    });
  }, [s.online, s.ready, firstWallet, firstCategory, lang]);

  // reminders ring from the phone itself (the app): offline, and without an account too
  useEffect(() => {
    if (!s.ready || !s.book) return;
    const id = window.setTimeout(() => {
      void import("../local-reminders")
        .then((m) =>
          m.scheduleLocalReminders(s.book, s.entries, {
            payTitle: (title) => t("phLocal.payTitle", { title }),
            collectTitle: (title) => t("phLocal.collectTitle", { title }),
            due: (amount, when) => (amount ? t("phLocal.dueAmount", { amount, when }) : t("phLocal.due", { when })),
            nudgeTitle: t("phLocal.nudgeTitle"),
            nudgeBody: t("phLocal.nudgeBody"),
            udharBody: t("phLocal.udharBody"),
            shortTitle: (amount, title) => t("safe.shortFor", { amount, title }),
            shortBody: (date) => t("safe.shortBody", { date }),
            emiTitle: (amount) => t("ploan.remindTitle", { amount }),
            emiBody: (name) => t("ploan.remindBody", { name }),
            weekTitle: (spent) => t("phLocal.weekTitle", { spent }),
            weekBody: (amount, diff) => (diff === null ? t("phLocal.weekSee") : diff === 0 ? t("phLocal.weekSame") : t(diff < 0 ? "phLocal.weekLess" : "phLocal.weekMore", { amount })),
          }),
        )
        .catch((e) => console.warn("[personal] local reminders", e));
    }, 1500);
    return () => window.clearTimeout(id);
  }, [s.ready, s.book, s.entries, t]);

  // pages the server still draws pick up changes once they reach it
  useEffect(() => onServerChanged(() => router.refresh()), [router]);

  // moving between pages: catch up with changes made elsewhere (at most every 10 s)
  const last = useRef(0);
  useEffect(() => {
    openAskedBook();
    if (Date.now() - last.current < 10_000) return;
    last.current = Date.now();
    void syncPersonal();
  }, [pathname]);

  const mine = s.ops;
  const waiting = mine.filter((o) => !o.error);
  const refused = mine.filter((o) => o.error);

  // a change the server didn't accept: say so once
  const seen = useRef<Set<number> | null>(null);
  useEffect(() => {
    const now = new Set(refused.map((o) => o.seq));
    if (seen.current && refused.some((o) => !seen.current!.has(o.seq))) toast.warning(t("phOff.refusedToast"), { action: { label: t("phOff.title"), onClick: () => setOpen(true) } });
    seen.current = now;
  }, [refused, t]);

  // without an account nothing is sent, so there's nothing "waiting": say where it's kept instead
  if (s.user === GUEST || (guest && !s.user)) return <GuestBanner />;

  const show = !s.online || waiting.length > 0 || refused.length > 0;
  const label = refused.length ? t("phOff.notSaved", { n: refused.length }) : waiting.length ? (s.syncing && s.online ? t("phOff.sending") : t("phOff.waiting", { n: waiting.length })) : t("phOff.offline");

  return (
    <>
      {show && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "no-print fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold shadow-lg ring-1 lg:bottom-6",
            refused.length ? "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:ring-rose-800" : "bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-800",
          )}
        >
          {refused.length ? <TriangleAlert className="size-4 shrink-0" /> : s.syncing && s.online ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <CloudOff className="size-4 shrink-0" />}
          <span className="truncate">{label}</span>
        </button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl border-0 px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="p-0">
            <SheetTitle>{t("phOff.title")}</SheetTitle>
            <SheetDescription>{t("phOff.desc")}</SheetDescription>
          </SheetHeader>

          {waiting.length === 0 && refused.length === 0 && (
            <p className="flex items-center gap-2 rounded-2xl bg-emerald-500/8 p-3 text-sm ring-1 ring-emerald-500/20">
              <CheckCircle2 className="size-4 text-success" /> {t("phOff.allSaved")}
            </p>
          )}

          {waiting.length > 0 && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{t("phOff.waitingTitle")}</h3>
                <Button size="sm" variant="outline" disabled={!s.online || s.syncing} onClick={() => void syncPersonal()}>
                  {s.syncing && s.online ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t("phOff.sendNow")}
                </Button>
              </div>
              <ul className="flex flex-col divide-y rounded-2xl ring-1 ring-foreground/10">
                {waiting.map((o) => (
                  <li key={o.seq} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{opLine(t, o, s)}</span>
                      {o.note && <span className="block truncate text-xs text-muted-foreground">{o.note}</span>}
                    </span>
                    {(o.entry?.amountPaise ?? o.amountPaise) ? <Money paise={o.entry?.amountPaise ?? o.amountPaise ?? 0} className="shrink-0 font-semibold" /> : null}
                  </li>
                ))}
              </ul>
              {waiting.some((o) => o.note) && s.failed && <p className="text-xs text-muted-foreground">{t("phOff.signIn")}</p>}
            </section>
          )}

          {refused.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">{t("phOff.refusedTitle")}</h3>
              <p className="text-xs text-muted-foreground">{t("phOff.refusedNote")}</p>
              <ul className="flex flex-col divide-y rounded-2xl ring-1 ring-rose-500/25">
                {refused.map((o) => (
                  <li key={o.seq} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {opLine(t, o, s)}
                        {(o.entry?.amountPaise ?? o.amountPaise) ? (
                          <>
                            {" · "}
                            <Money paise={o.entry?.amountPaise ?? o.amountPaise ?? 0} />
                          </>
                        ) : null}
                      </span>
                      <span className="block text-xs text-rose-700 dark:text-rose-300">{o.error}</span>
                      {o.req?.path === "/me/personal/bills" && <span className="block text-xs text-muted-foreground">{t("phOff.billRefusedNote")}</span>}
                    </span>
                    <Button size="icon-sm" variant="ghost" aria-label={t("phOff.dismiss")} onClick={() => dismissOp(o.seq)}>
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Personal Hisab without an account: it's kept on this phone; an account keeps it safe (and everything moves across). */
function GuestBanner() {
  const t = useT();
  const next = encodeURIComponent("/personal");
  return (
    <div className="bg-hero no-print mb-4 flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold">
          <Smartphone className="size-[1.125rem]" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-white/75">
          <b className="block font-semibold text-white">{t("phGuest.title")}</b>
          {t("phGuest.desc")}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href={`/register?next=${next}`} className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-gold px-4 text-sm font-bold text-gold-foreground hover:bg-gold/90 sm:flex-none">
          {t("phGuest.create")}
        </Link>
        <Link href={`/login?next=${next}`} className="inline-flex h-10 flex-1 items-center justify-center rounded-xl px-4 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/10 sm:flex-none">
          {t("phGuest.signIn")}
        </Link>
      </div>
    </div>
  );
}
