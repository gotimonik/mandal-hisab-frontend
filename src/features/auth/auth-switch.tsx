"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";

/** "Sign in | Create account" at the top of both cards: always clear where you are, one tap to switch. */
export function AuthSwitch({ current, next }: { current: "signin" | "signup"; next?: string | null }) {
  const t = useT();
  const q = next && next.startsWith("/") && !next.startsWith("//") ? `?next=${encodeURIComponent(next)}` : "";
  const tabs = [
    { key: "signin", href: `/login${q}`, label: t("auth.signIn") },
    { key: "signup", href: `/register${q}`, label: t("auth.createAccountBtn") },
  ] as const;
  return (
    <nav aria-label={t("auth.signIn")} className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
      {tabs.map((x) => {
        const on = x.key === current;
        return (
          <Link
            key={x.key}
            href={x.href}
            replace
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex h-10 items-center justify-center rounded-full text-sm font-semibold transition-colors",
              on ? "bg-card text-foreground shadow-sm ring-1 ring-foreground/[0.06]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {x.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** A password field with a show / hide eye (no "type it twice" field needed). */
export function PasswordInput({ className, ...props }: ComponentProps<typeof Input>) {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={cn("pr-11", className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t("auth.hidePw") : t("auth.showPw")}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
