"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Check, KeyRound, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { registerAction } from "@/app/actions/auth";
import { AuthCard } from "./auth-card";
import { SocialSignIn, useSocialAvailable } from "./social-sign-in";
import { useGuestData } from "@/features/personal/guest-start";
import { AuthSwitch, PasswordInput } from "./auth-switch";
import { RegisterSchema } from "./schemas";
import { useT } from "@/i18n/client";
import { useReady } from "@/lib/use-ready";
import { track } from "@/lib/analytics";

export function RegisterForm() {
  const router = useRouter();
  const t = useT();
  const ready = useReady();
  const sp = useSearchParams();
  // a hisab made on this phone without an account: after signing up, open Personal Hisab so it moves across
  const guestData = useGuestData();
  const nextParam = sp.get("next") ?? (guestData ? "/personal" : null);
  const next = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : null;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const invited = !!next?.startsWith("/invite");
  const invitedEmail = sp.get("email") ?? "";
  const invitedName = sp.get("name") ?? "";
  const form = useForm<z.infer<typeof RegisterSchema>>({ resolver: zodResolver(RegisterSchema), defaultValues: { name: invitedName, email: invitedEmail, phone: "", password: "" } });
  // Google / Apple first: the email form opens on a tap — or straight away for an invitation,
  // or when neither button is offered here
  const social = useSocialAvailable();
  const [emailOpen, setEmailOpen] = useState(false);
  const showEmail = emailOpen || invited || !social;
  // the page can be served from a static shell: make sure the invited name/email land in the fields
  useEffect(() => {
    if (invitedEmail && !form.getValues("email")) form.setValue("email", invitedEmail);
    if (invitedName && !form.getValues("name")) form.setValue("name", invitedName);
  }, [invitedEmail, invitedName, form]);
  const lockEmail = invited && !!invitedEmail;
  const e = form.formState.errors;

  const onSubmit = form.handleSubmit(({ phone, ...values }) =>
    start(async () => {
      setError(null);
      // Registering from an invitation link: its token proves the email, so no verification step.
      const inviteToken = next?.startsWith("/invite") ? (new URLSearchParams(next.split("?")[1] ?? "").get("token") ?? undefined) : undefined;
      const res = await registerAction({ ...values, phone: phone || undefined, inviteToken });
      if (!res.ok) {
        if (res.fieldErrors) for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as "email", { message: v });
        return setError(res.error);
      }
      track("sign_up", { method: "email" });
      if (!res.data.verified) {
        const q = new URLSearchParams({ email: values.email });
        if (next) q.set("next", next);
        return router.replace(`/check-email?${q}`);
      }
      router.replace(next ?? "/onboarding?auto=1");
      router.refresh();
    }),
  );

  return (
    <AuthCard
      title={invited ? t("auth.invitedTitle") : t("auth.createTitle")}
      description={invited ? t("auth.invitedDesc") : t("auth.createDesc")}
      footer={
        <>
          {t("auth.already")}{" "}
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-primary underline-offset-4 hover:underline">
            {t("auth.signIn")}
          </Link>
        </>
      }
    >
      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {!invited && <AuthSwitch current="signup" next={next} />}
        {!invited && (
          <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {[t("auth.perk1"), t("auth.perk2"), t("auth.perk3")].map((p) => (
              <li key={p} className="flex items-center gap-1">
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" /> {p}
              </li>
            ))}
          </ul>
        )}
        {next?.startsWith("/onboarding?join") && (
          <p role="note" className="flex items-start gap-2 rounded-xl bg-sky-500/10 px-3 py-2 text-sm text-sky-900 dark:text-sky-100">
            <KeyRound className="mt-0.5 size-4 shrink-0" /> {t("auth.joinHint")}
          </p>
        )}
        {!invited && <SocialSignIn next={next} signUp />}
        <FormError message={error} />
        {!showEmail ? (
          <Button type="button" variant="outline" size="lg" onClick={() => setEmailOpen(true)}>
            <Mail /> {t("auth.emailSignUp")}
          </Button>
        ) : (
          <>
            <Field label={t("auth.fullName")} htmlFor="name" error={e.name?.message}>
              <Input id="name" autoComplete="name" aria-invalid={!!e.name} {...form.register("name")} />
            </Field>
            <Field label={t("auth.email")} htmlFor="email" error={e.email?.message} hint={lockEmail ? t("auth.invitedEmailHint") : undefined}>
              <Input id="email" type="email" autoComplete="email" inputMode="email" readOnly={lockEmail} className={lockEmail ? "bg-muted/60 text-muted-foreground" : undefined} aria-invalid={!!e.email} {...form.register("email")} />
            </Field>
            <Field label={t("auth.mobileOptional")} htmlFor="phone" error={e.phone?.message}>
              <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" aria-invalid={!!e.phone} {...form.register("phone")} />
            </Field>
            <Field label={t("auth.password")} htmlFor="password" error={e.password?.message} hint={t("auth.passwordHint")}>
              <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!e.password} {...form.register("password")} />
            </Field>
            <Button type="submit" disabled={!ready || pending} size="lg">
              {pending && <Loader2 className="animate-spin" />} {t("auth.createAccountBtn")}
            </Button>
          </>
        )}
      </form>
    </AuthCard>
  );
}
