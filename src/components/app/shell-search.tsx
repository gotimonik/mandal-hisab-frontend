"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, Phone, Search, X } from "lucide-react";
import { apiRead } from "@/app/actions/api";
import { BottomSheet } from "@/components/app/bottom-sheet";
import { MemberAvatar } from "@/components/app/bits";
import { useMoney } from "@/components/app/currency";
import { Input } from "@/components/ui/input";
import { CollectDuesDialog } from "@/features/members/collect-dues-dialog";
import { useT } from "@/i18n/client";
import type { NavItem } from "@/lib/nav";
import type { Member, Paged } from "@/lib/types";

const owes = (m: Member) => (m.outstandingPaise ?? 0) + (m.upadInterestDuePaise ?? 0) + (m.upadInstallmentDuePaise ?? 0);

/**
 * Find a member from anywhere, and collect, call or open their page right there. Before anything
 * is typed it lists who has to pay now. Typing a screen's name ("cash book") finds that too.
 */
export function ShellSearch({ orgId, nav, canCollect, open, onOpenChange }: { orgId: string; nav: NavItem[]; canCollect: boolean; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("go.search")} className="h-[92dvh]!">
      {open && <Results orgId={orgId} nav={nav} canCollect={canCollect} close={() => onOpenChange(false)} />}
    </BottomSheet>
  );
}

function Results({ orgId, nav, canCollect, close }: { orgId: string; nav: NavItem[]; canCollect: boolean; close: () => void }) {
  const t = useT();
  const money = useMoney();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; items: Member[]; failed?: boolean } | null>(null);
  const [again, setAgain] = useState(0);
  const asked = useRef(0);
  const needle = q.trim();

  useEffect(() => {
    const n = ++asked.current;
    const id = window.setTimeout(
      async () => {
        const query = needle ? `q=${encodeURIComponent(needle)}&pageSize=20` : "due=1&pageSize=20";
        const r = await apiRead<Paged<Member>>(`/orgs/${orgId}/members?${query}`).catch(() => null);
        // only the answer to what is typed now
        if (n !== asked.current) return;
        setFound(r?.ok ? { q: needle, items: r.data.items } : { q: needle, items: [], failed: true });
      },
      needle ? 250 : 0,
    );
    return () => window.clearTimeout(id);
  }, [orgId, needle, again]);

  const screens = needle.length < 2 ? [] : nav.filter((n) => n.label.toLowerCase().includes(needle.toLowerCase())).slice(0, 5);
  const loading = !found || found.q !== needle;
  const items = found?.items ?? [];

  return (
    <>
      <div className="relative shrink-0">
        {loading ? <Loader2 className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 animate-spin text-muted-foreground" /> : <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />}
        <Input autoFocus type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("go.searchPh")} aria-label={t("go.searchPh")} className="h-12 rounded-2xl pr-11 pl-11 text-base [&::-webkit-search-cancel-button]:hidden" />
        {q && (
          <button type="button" aria-label={t("common.clearSearch")} onClick={() => setQ("")} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-2 text-muted-foreground active:bg-muted">
            <X className="size-4" />
          </button>
        )}
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-2">
        {screens.length > 0 && (
          <section className="mb-3">
            <h3 className="px-1 pb-1 text-xs font-semibold text-muted-foreground">{t("go.screens")}</h3>
            <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-border">
              {screens.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} onClick={close} className="flex min-h-12 items-center justify-between px-3.5 text-[0.9375rem] font-semibold active:bg-muted">
                    {s.label} <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {(items.length > 0 || !screens.length) && <h3 className="px-1 pb-1 text-xs font-semibold text-muted-foreground">{needle ? t("go.members") : t("go.owing")}</h3>}
        {items.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-border" aria-busy={loading || undefined}>
            {items.map((m) => {
              const due = owes(m);
              return (
                <li key={m._id} className="flex items-center gap-2 py-2 pr-2.5 pl-3">
                  <Link href={`/org/${orgId}/members/${m._id}`} onClick={close} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 active:bg-muted">
                    <MemberAvatar name={m.name} />
                    <span className="min-w-0">
                      <span className="block truncate text-[0.9375rem] font-semibold">{m.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {m.membershipNumber} · {t("common.savings")} {money.short(m.balancePaise ?? 0)}
                      </span>
                    </span>
                  </Link>
                  {/* no room for both: whoever owes gets Collect, the rest a call button */}
                  {m.phone && !(due > 0) && (
                    <a href={`tel:${m.phone}`} aria-label={t("common.callX", { name: m.name })} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-sky-700">
                      <Phone className="size-4" />
                    </a>
                  )}
                  {due > 0 &&
                    (canCollect ? (
                      <CollectDuesDialog memberId={m._id} memberName={m.name} duePaise={due} onDone={() => setAgain((n) => n + 1)} />
                    ) : (
                      <span className="shrink-0 rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-700">{money.short(due)}</span>
                    ))}
                </li>
              );
            })}
          </ul>
        ) : (
          !loading && !screens.length && <p className="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">{found?.failed ? t("go.failed") : needle ? t("go.none", { q: needle }) : t("go.noOne")}</p>
        )}
      </div>
    </>
  );
}
