"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";

/** The person's other Mandals in one tidy list; with many of them, a box to find one by name. */
export function MandalList({ items }: { items: { id: string; name: string; row: ReactNode }[] }) {
  const t = useT();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle ? items.filter((i) => i.name.toLowerCase().includes(needle)) : items;
  return (
    <>
      {items.length > 6 && (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("onb.findMandal")} aria-label={t("onb.findMandal")} className="pl-10" />
        </div>
      )}
      {shown.length === 0 ? (
        <p className="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">{t("onb.noMatch")}</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/[0.06]">
          {shown.map((i) => (
            <li key={i.id}>{i.row}</li>
          ))}
        </ul>
      )}
    </>
  );
}
