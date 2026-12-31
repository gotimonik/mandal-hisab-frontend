"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, BookOpenCheck, CalendarDays, ChevronDown, ChevronRight, Landmark, Loader2, MapPin, Sparkles } from "lucide-react";
import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { IconChip } from "@/components/app/bits";
import { useApiSubmit } from "@/components/app/use-api-form";
import { optionalRupees } from "@/lib/schemas";
import { todayISO } from "@/lib/format";
import { lastDayOfPrevMonth, monthAfter } from "@/features/opening-import/sheet";
import { DURATIONS, endMonthFor } from "@/lib/months";
import { CURRENCIES, DEFAULT_CURRENCY, moneyFmt } from "@/lib/currency";
import { useLang, useT } from "@/i18n/client";
import { intlLocale, monthName, type Key } from "@/i18n/core";
import type { Tone } from "@/lib/tones";

const Schema = z
  .object({
    /** "running": already running on paper — the setup brings in where it stands on the closing date */
    kind: z.enum(["new", "running"]),
    closedOn: z.string().optional(),
    upadRate: z.string().trim().optional(),
    name: z.string().trim().min(3, "Enter the Mandal name").max(120),
    description: z.string().trim().max(500).optional(),
    currency: z.string().length(3),
    monthlyHaptaAmount: optionalRupees,
    haptaStartMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month"),
    haptaDueDay: z.coerce.number().int().min(1, "1–28").max(28, "1–28"),
    duration: z.string(),
    customEndMonth: z.string().optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    contactPhone: z.string().trim().max(20).optional(),
    registrationNumber: z.string().trim().max(100).optional(),
    financialYearStartMonth: z.coerce.number().int().min(1).max(12),
  })
  .refine((v) => v.duration !== "custom" || /^\d{4}-(0[1-9]|1[0-2])$/.test(v.customEndMonth ?? ""), { message: "Choose the last month", path: ["customEndMonth"] })
  .refine((v) => v.duration !== "custom" || (v.customEndMonth ?? "") >= v.haptaStartMonth, { message: "Must be on or after the first hapta month", path: ["customEndMonth"] })
  .refine((v) => v.kind !== "running" || /^\d{4}-\d{2}-\d{2}$/.test(v.closedOn ?? ""), { message: "Choose the date", path: ["closedOn"] })
  .refine((v) => v.kind !== "running" || (v.closedOn ?? "") <= todayISO(), { message: "Can't be in the future", path: ["closedOn"] })
  .refine((v) => v.kind !== "running" || !!v.monthlyHaptaAmount, { message: "Enter the hapta", path: ["monthlyHaptaAmount"] })
  .refine((v) => !v.upadRate || (/^\d{1,3}(\.\d{1,4})?$/.test(v.upadRate) && Number(v.upadRate) <= 100), { message: "Enter a rate like 1.5", path: ["upadRate"] });

const DURATION_KEY: Record<string, Key> = { "": "onb.dur.none", "12": "onb.dur.y1", "24": "onb.dur.y2", "36": "onb.dur.y3", "60": "onb.dur.y5", custom: "onb.dur.custom" };

/** One titled block of the form: coloured icon, heading, then its fields. */
function Section({ icon, tone, title, children }: { icon: React.ReactNode; tone: Tone; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-muted/40 p-4 ring-1 ring-foreground/[0.05]">
      <h3 className="flex items-center gap-2.5 text-[0.9375rem] font-bold">
        <IconChip tone={tone} size="sm">
          {icon}
        </IconChip>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** One of the two big first choices: a new Mandal, or one already running on paper. */
function KindCard({ icon, tone, title, desc, onClick }: { icon: React.ReactNode; tone: Tone; title: string; desc: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl bg-muted/40 p-4 text-left ring-1 ring-foreground/[0.06] transition-colors hover:bg-muted hover:ring-primary/30 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
      <IconChip tone={tone}>{icon}</IconChip>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-bold">{title}</span>
        <span className="block text-sm text-muted-foreground">{desc}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/**
 * "Start a new Mandal". It first asks whether the Mandal is new or already running on paper:
 *  - new: name & currency, monthly hapta from a month, how long it runs;
 *  - running: name, the hapta, upad interest and the date the registers were closed — then it
 *    goes straight to the setup, which brings in each member's savings and upad on that date
 *    (so no old months of hapta show up as dues).
 * Optional details stay folded away in both.
 */
export function CreateOrgForm() {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [chosen, setChosen] = useState(false);
  const form = useForm<z.input<typeof Schema>, unknown, z.output<typeof Schema>>({
    resolver: zodResolver(Schema),
    defaultValues: { kind: "new", closedOn: lastDayOfPrevMonth(todayISO()), upadRate: "", name: "", description: "", currency: DEFAULT_CURRENCY, monthlyHaptaAmount: "", haptaStartMonth: todayISO().slice(0, 7), haptaDueDay: 10, duration: "", customEndMonth: "", city: "", state: "", contactPhone: "", registrationNumber: "", financialYearStartMonth: 4 },
  });
  const { submit, pending, error } = useApiSubmit(form);
  const e = form.formState.errors;
  const money = moneyFmt(form.watch("currency"));
  const end = endMonthFor(form.watch("haptaStartMonth"), form.watch("duration"), form.watch("customEndMonth"));
  const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(intlLocale(lang), { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, i, 1))));
  const custom = form.watch("duration") === "custom";
  const running = form.watch("kind") === "running";
  const closedOn = form.watch("closedOn");
  const pick = (kind: "new" | "running") => {
    form.setValue("kind", kind);
    setChosen(true);
  };

  if (!chosen) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[0.9375rem] font-semibold">{t("onb.kindQ")}</p>
        <KindCard icon={<Sparkles />} tone="indigo" title={t("onb.kindNew")} desc={t("onb.kindNewDesc")} onClick={() => pick("new")} />
        <KindCard icon={<BookOpenCheck />} tone="emerald" title={t("onb.kindRunning")} desc={t("onb.kindRunningDesc")} onClick={() => pick("running")} />
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit((v) =>
        submit<{ id: string }>(
          {
            path: "/organizations",
            body:
              v.kind === "running"
                ? // the hapta in the app starts the month after the registers were closed; the creator is in the setup sheet with everyone else
                  (({ kind: _k, duration: _d, customEndMonth: _c, ...rest }) => ({ ...rest, description: v.description || undefined, haptaStartMonth: monthAfter(v.closedOn!), upadRate: v.upadRate || undefined, creatorIsMember: false }))(v)
                : (({ kind: _k, closedOn: _co, upadRate: _r, duration, customEndMonth, ...rest }) => ({ ...rest, description: v.description || undefined, monthlyHaptaAmount: v.monthlyHaptaAmount || undefined, endMonth: endMonthFor(v.haptaStartMonth, duration, customEndMonth) }))(v),
          },
          { success: t("onb.registered"), onSuccess: (o) => router.push(v.kind === "running" ? `/org/${o.id}/settings/import` : `/org/${o.id}`) },
        ),
      )}
    >
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted/50 px-3 py-2 text-sm">
        <span className="font-semibold">{running ? t("onb.kindRunning") : t("onb.kindNew")}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => setChosen(false)}>
          <ArrowLeft /> {t("onb.kindChange")}
        </Button>
      </div>

      <FormError message={error} />

      <Section icon={<Landmark />} tone="indigo" title={t("onb.secBasics")}>
        <Field label={t("onb.name")} htmlFor="org-name" error={e.name?.message}>
          <Input id="org-name" autoComplete="organization" {...form.register("name")} aria-invalid={!!e.name} />
        </Field>
        <Field label={t("onb.desc")} htmlFor="org-desc">
          <Textarea id="org-desc" rows={2} maxLength={500} placeholder={t("onb.descPh")} {...form.register("description")} />
        </Field>
        <Field label={t("onb.currency")} htmlFor="org-currency" hint={t("onb.currencyHint")}>
          <NativeSelect id="org-currency" {...form.register("currency")}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name} ({moneyFmt(c.code).symbol})
              </option>
            ))}
          </NativeSelect>
        </Field>
      </Section>

      {running ? (
        <Section icon={<BookOpenCheck />} tone="emerald" title={t("onb.secRunning")}>
          <Field label={t("onb.closedOn")} htmlFor="org-closed" error={e.closedOn?.message} hint={closedOn && /^\d{4}-\d{2}-\d{2}$/.test(closedOn) ? t("onb.closedOnHint", { month: monthName(lang, monthAfter(closedOn)) }) : undefined}>
            <Input id="org-closed" type="date" max={todayISO()} {...form.register("closedOn")} aria-invalid={!!e.closedOn} />
          </Field>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            <Field label={t("onb.haptaShare", { cur: money.symbol })} htmlFor="org-hapta-r" error={e.monthlyHaptaAmount?.message} hint={t("onb.haptaShareHint")}>
              <Input id="org-hapta-r" inputMode="decimal" placeholder="500" {...form.register("monthlyHaptaAmount")} aria-invalid={!!e.monthlyHaptaAmount} />
            </Field>
            <Field label={t("onb.dueDay")} htmlFor="org-hdue-r" error={e.haptaDueDay?.message}>
              <Input id="org-hdue-r" type="number" inputMode="numeric" min={1} max={28} {...form.register("haptaDueDay")} />
            </Field>
          </div>
          <Field label={t("onb.upadRate")} htmlFor="org-rate" error={e.upadRate?.message} hint={t("onb.upadRateHint")}>
            <Input id="org-rate" inputMode="decimal" placeholder="1.5" {...form.register("upadRate")} />
          </Field>
          <p className="rounded-xl bg-emerald-500/8 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-500/20 dark:text-emerald-200">{t("onb.runningNext")}</p>
        </Section>
      ) : (
      <Section icon={<CalendarDays />} tone="emerald" title={t("onb.secHapta")}>
        <Field label={t("onb.hapta", { cur: money.symbol })} htmlFor="org-hapta" error={e.monthlyHaptaAmount?.message} hint={t("onb.haptaHint")}>
          <Input id="org-hapta" inputMode="decimal" placeholder="500" {...form.register("monthlyHaptaAmount")} />
        </Field>
        {/* one per row on narrow phones: iPhone's month picker has a fixed natural width */}
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Field label={t("onb.fromMonth")} htmlFor="org-hstart" error={e.haptaStartMonth?.message}>
            <Input id="org-hstart" type="month" {...form.register("haptaStartMonth")} />
          </Field>
          <Field label={t("onb.dueDay")} htmlFor="org-hdue" error={e.haptaDueDay?.message}>
            <Input id="org-hdue" type="number" inputMode="numeric" min={1} max={28} {...form.register("haptaDueDay")} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Field label={t("onb.howLong")} htmlFor="org-duration" hint={end ? t("onb.lastHapta", { month: monthName(lang, end, "short") }) : t("onb.endLater")} className={custom ? undefined : "min-[400px]:col-span-2"}>
            <NativeSelect id="org-duration" {...form.register("duration")}>
              {DURATIONS.map(([k]) => (
                <option key={k} value={k}>
                  {t(DURATION_KEY[k])}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {custom && (
            <Field label={t("onb.lastMonth")} htmlFor="org-end" error={e.customEndMonth?.message}>
              <Input id="org-end" type="month" {...form.register("customEndMonth")} />
            </Field>
          )}
        </div>
      </Section>
      )}

      <details className="group rounded-2xl bg-muted/40 ring-1 ring-foreground/[0.05] [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2.5 p-4">
          <IconChip tone="sky" size="sm">
            <MapPin />
          </IconChip>
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] font-bold">{t("onb.secMore")}</span>
            <span className="block text-xs text-muted-foreground">{t("onb.secMoreHint")}</span>
          </span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-2">
          <Field label={t("onb.city")} htmlFor="org-city">
            <Input id="org-city" autoComplete="address-level2" {...form.register("city")} />
          </Field>
          <Field label={t("onb.state")} htmlFor="org-state">
            <Input id="org-state" autoComplete="address-level1" {...form.register("state")} />
          </Field>
          <Field label={t("onb.phone")} htmlFor="org-phone" error={e.contactPhone?.message}>
            <Input id="org-phone" type="tel" inputMode="tel" {...form.register("contactPhone")} />
          </Field>
          <Field label={t("onb.reg")} htmlFor="org-reg">
            <Input id="org-reg" {...form.register("registrationNumber")} />
          </Field>
          <Field label={t("onb.fy")} htmlFor="org-fy" className="sm:col-span-2">
            <NativeSelect id="org-fy" {...form.register("financialYearStartMonth")}>
              {months.map((m, i) => (
                <option key={i} value={i + 1}>
                  {m}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </details>

      <Button type="submit" size="lg" disabled={pending} className="h-12 w-full rounded-2xl text-base">
        {pending && <Loader2 className="animate-spin" />} {running ? t("onb.submitRunning") : t("onb.submit")}
      </Button>
    </form>
  );
}
