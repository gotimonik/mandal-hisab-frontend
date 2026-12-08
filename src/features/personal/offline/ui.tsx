"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useParams, usePathname } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shareCsvInApp } from "@/components/app/export-csv-button";
import { useT } from "@/i18n/client";
import { todayISO } from "@/lib/format";
import type { Book } from "../entry-dialog";
import { walletBalances } from "./model";
import { pushQuery } from "./personal-offline";
import { usePersonalStore } from "./store";

/** The book on this device, its wallets with balances, and today — for the Personal Hisab pages. */
export function useLocal() {
  const s = usePersonalStore();
  const today = todayISO();
  const book = s.book!;
  const wallets = useMemo(() => walletBalances(book, s.entries), [book, s.entries]);
  const forms: Book = useMemo(() => ({ wallets: book.wallets, categories: book.categories }), [book]);
  return { s, book, entries: s.entries, wallets, forms, today };
}

const onPop = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
};

/**
 * A wallet's / category's id from the address itself. Offline, the page may come from a copy kept
 * for another one (public/sw.js keeps one copy per screen), so the route's own params can be stale:
 * the first render matches that copy, then this follows the address.
 */
export function useIdFromPath(prefix: "/personal/wallets/" | "/personal/categories/", param: string) {
  const params = useParams<Record<string, string>>();
  usePathname(); // re-read after in-app navigation
  return useSyncExternalStore(
    onPop,
    () => {
      const p = window.location.pathname;
      return p.startsWith(prefix) ? decodeURIComponent(p.slice(prefix.length).split("/")[0]) : params[param];
    },
    () => params[param],
  );
}

/** "Page 2 of 5" with Previous / Next, changing ?page= without asking the server. */
export function LocalPagination({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="mt-3 text-xs text-muted-foreground">{t("members.records", { n: total })}</p>;
  const go = (p: number) => {
    pushQuery({ page: p > 1 ? String(p) : null });
    window.scrollTo({ top: 0 });
  };
  return (
    <nav className="mt-3 flex items-center justify-between gap-2 text-sm" aria-label="Pagination">
      <span className="text-xs text-muted-foreground">{t("members.pageOf", { page, pages, n: total })}</span>
      <div className="flex gap-1">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => go(page - 1)}>
          <ChevronLeft /> {t("members.prev")}
        </Button>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => go(page + 1)}>
          {t("members.next")} <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}

/** "Download CSV" made on this device (works offline): saved in the browser, or shared from the app. */
export function LocalCsvButton({ name, build, children }: { name: string; build: () => string; children: React.ReactNode }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const csv = build();
          if (Capacitor.isNativePlatform()) await shareCsvInApp(name, csv);
          else {
            const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
          }
        } catch {
          toast.error(t("phOff.vNotSavedFile"));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Download />} {children}
    </Button>
  );
}
