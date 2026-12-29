import type { ReactNode } from "react";
import { Money } from "@/components/app/money";
import { cn } from "@/lib/utils";

export interface PassbookLine {
  key: string;
  title: ReactNode;
  sub?: ReactNode;
  /** + in, − out; left out on opening / closing lines */
  paise?: number;
  balancePaise?: number;
  strong?: boolean;
}

/** A passbook on a phone: what and when on the left, the amount and the balance after it on the right. Nothing scrolls sideways. */
export function PassbookList({ lines, balanceLabel, owing = false }: { lines: PassbookLine[]; balanceLabel: string; /** + means owed (a statement), so it isn't shown in green */ owing?: boolean }) {
  return (
    <ul className="divide-y overflow-hidden rounded-2xl bg-card text-sm shadow-card ring-1 ring-foreground/[0.06] sm:hidden print:hidden">
      {lines.map((l) => (
        <li key={l.key} className={cn("flex items-center justify-between gap-3 px-3.5 py-3", l.strong && "bg-muted/40")}>
          <span className="min-w-0">
            <span className="block font-semibold">{l.title}</span>
            {l.sub && <span className="block text-xs break-words text-muted-foreground">{l.sub}</span>}
          </span>
          <span className="shrink-0 text-right">
            {l.paise !== undefined && (
              <span className={cn("block font-bold tabular-nums", l.paise > 0 !== owing ? "text-success" : "text-destructive")}>
                {l.paise > 0 ? "+ " : "− "}
                <Money paise={Math.abs(l.paise)} />
              </span>
            )}
            {l.balancePaise !== undefined && (
              <span className={l.paise === undefined ? "block font-bold" : "block text-xs text-muted-foreground"}>
                {l.paise !== undefined && `${balanceLabel} `}
                <Money paise={l.balancePaise} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
