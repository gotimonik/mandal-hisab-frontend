"use client";

import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buttonVariants } from "@/components/ui/button";
import { dropQueryParam } from "@/components/app/form-dialog";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { OnboardingActions } from "./onboarding-actions";

type Tab = "join" | "create";

/**
 * "New Mandal" and "Join a Mandal" at the top of the Mandal list; each opens its form over the
 * page. `initial`: open straight away (links with ?new=1, ?join=1 or ?code=…).
 */
export function JoinOrCreate({ initial, code }: { initial?: Tab; code?: string }) {
  const t = useT();
  const [open, setOpen] = useState(!!initial);
  const [tab, setTab] = useState<Tab>(initial ?? "create");
  const show = (x: Tab) => {
    setTab(x);
    setOpen(true);
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" aria-haspopup="dialog" onClick={() => show("create")} className={cn(buttonVariants(), "h-12 min-w-0 rounded-2xl px-2 text-[0.9375rem] font-semibold md:h-12")}>
          <Plus className="size-5" /> <span className="truncate">{t("onb.tabCreate")}</span>
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => show("join")} className={cn(buttonVariants({ variant: "outline" }), "h-12 min-w-0 rounded-2xl px-2 text-[0.9375rem] font-semibold text-primary md:h-12")}>
          <Search className="size-[1.125rem]" /> <span className="truncate">{t("onb.tabJoin")}</span>
        </button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          // a refresh shouldn't open it again
          if (!o) ["new", "join", "code"].forEach(dropQueryParam);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("onb.joinOrNew")}</DialogTitle>
          </DialogHeader>
          {open && <OnboardingActions key={tab} plain defaultTab={tab} defaultCode={code} focusJoin={tab === "join" && !!initial} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
