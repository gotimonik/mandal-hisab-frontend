import { Suspense } from "react";
import Link from "next/link";
import { DoorClosed } from "lucide-react";
import { IconChip } from "@/components/app/bits";
import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/i18n/server";

/** Any address that isn't there, and a Mandal the person isn't in (or not yet). */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
      <Suspense fallback={null}>
        <Words />
      </Suspense>
    </main>
  );
}

async function Words() {
  const { t } = await getT();
  return (
    <>
      <IconChip tone="indigo" size="lg">
        <DoorClosed />
      </IconChip>
      <h1 className="text-xl font-bold">{t("misc.nf.siteTitle")}</h1>
      <p className="text-[0.9375rem] text-muted-foreground">{t("misc.nf.siteDesc")}</p>
      <Link href="/onboarding" className={buttonVariants({ size: "lg", className: "mt-2" })}>
        {t("misc.nf.home")}
      </Link>
    </>
  );
}
