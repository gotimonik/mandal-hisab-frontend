"use client";

import { useState, type ReactNode } from "react";
import { Calculator, Car, Landmark, Percent, Sprout, Users } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { IconChip } from "@/components/app/bits";
import { Field } from "@/components/app/field";
import { WhatsAppButton } from "@/components/app/whatsapp-button";
import { useMoney } from "@/components/app/currency";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import type { Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { emi, fd, sip } from "./money-math";

/**
 * Money tools for everyday questions: what EMI a loan costs, what a SIP grows to, what an FD gives,
 * village-style interest ("2 rupees per hundred a month"), and splitting a bill between friends.
 * Pure arithmetic on the phone — nothing is saved, works offline.
 */

const num = (v: string) => {
  const n = Number(v.replace(/[,\s₹]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const P = (rupees: number) => Math.round(rupees * 100);

type ToolKey = "emi" | "sip" | "fd" | "byaj" | "split";
const TOOLS: { key: ToolKey; icon: ReactNode; tone: Tone }[] = [
  { key: "emi", icon: <Car />, tone: "indigo" },
  { key: "sip", icon: <Sprout />, tone: "emerald" },
  { key: "fd", icon: <Landmark />, tone: "sky" },
  { key: "byaj", icon: <Percent />, tone: "amber" },
  { key: "split", icon: <Users />, tone: "violet" },
];

export function ToolsPage() {
  const t = useT();
  const [tool, setTool] = useState<ToolKey>("emi");
  return (
    <div className="max-w-3xl">
      <PageHeader title={t("ph.tools.title")} description={t("ph.tools.desc")} />
      <div role="tablist" aria-label={t("ph.tools.title")} className="mb-4 grid grid-cols-5 gap-1.5">
        {TOOLS.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={tool === x.key} onClick={() => setTool(x.key)} className={cn("flex flex-col items-center gap-1.5 rounded-2xl bg-card px-1 py-2.5 text-center ring-1 ring-foreground/[0.08] transition-colors", tool === x.key ? "ring-2 ring-primary" : "hover:bg-muted/60")}>
            <IconChip tone={x.tone} size="sm">
              {x.icon}
            </IconChip>
            <span className="text-[11.5px] leading-tight font-semibold">{t(`ph.tools.${x.key}.name`)}</span>
          </button>
        ))}
      </div>
      {tool === "emi" && <Emi />}
      {tool === "sip" && <Sip />}
      {tool === "fd" && <Fd />}
      {tool === "byaj" && <Byaj />}
      {tool === "split" && <Split />}
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-3xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">{children}</section>;
}
function Inputs({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{children}</div>;
}
function NumField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input id={id} inputMode="decimal" autoComplete="off" className="text-base font-semibold tabular-nums" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
function Result({ main, mainLabel, rows }: { main: string; mainLabel: string; rows: { label: string; value: string; cls?: string }[] }) {
  return (
    <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-foreground/[0.08]">
      <div className="bg-hero px-4 py-4 text-white">
        <p className="text-xs text-white/80">{mainLabel}</p>
        <p className="text-3xl font-extrabold tabular-nums">{main}</p>
      </div>
      <dl className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className={cn("font-bold tabular-nums", r.cls)}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Emi() {
  const t = useT();
  const m = useMoney();
  const [amount, setAmount] = useState("500000");
  const [rate, setRate] = useState("10.5");
  const [months, setMonths] = useState("60");
  const r = emi(num(amount), num(rate), Math.round(num(months)));
  return (
    <Card>
      <Inputs>
        <NumField id="emi-a" label={t("ph.tools.emi.amount")} value={amount} onChange={setAmount} />
        <NumField id="emi-r" label={t("ph.tools.yearRate")} value={rate} onChange={setRate} />
        <NumField id="emi-n" label={t("ph.tools.emi.months")} value={months} onChange={setMonths} hint={num(months) >= 12 ? t("ph.tools.years", { n: Math.round((num(months) / 12) * 10) / 10 }) : undefined} />
      </Inputs>
      <Result
        mainLabel={t("ph.tools.emi.result")}
        main={m.fmt(P(r.emi))}
        rows={[
          { label: t("ph.tools.emi.interest"), value: m.fmt(P(r.interest)), cls: "text-rose-700" },
          { label: t("ph.tools.emi.total"), value: m.fmt(P(r.total)) },
        ]}
      />
    </Card>
  );
}

function Sip() {
  const t = useT();
  const m = useMoney();
  const [monthly, setMonthly] = useState("2000");
  const [rate, setRate] = useState("12");
  const [years, setYears] = useState("10");
  const r = sip(num(monthly), num(rate), num(years));
  return (
    <Card>
      <Inputs>
        <NumField id="sip-a" label={t("ph.tools.sip.monthly")} value={monthly} onChange={setMonthly} />
        <NumField id="sip-r" label={t("ph.tools.sip.rate")} value={rate} onChange={setRate} />
        <NumField id="sip-y" label={t("ph.tools.yearsLabel")} value={years} onChange={setYears} />
      </Inputs>
      <Result
        mainLabel={t("ph.tools.sip.result", { n: num(years) })}
        main={m.fmt(P(r.value))}
        rows={[
          { label: t("ph.tools.sip.invested"), value: m.fmt(P(r.invested)) },
          { label: t("ph.tools.gain"), value: m.fmt(P(r.gain)), cls: "text-emerald-700" },
        ]}
      />
      <p className="mt-2 text-xs text-muted-foreground">{t("ph.tools.sip.note")}</p>
    </Card>
  );
}

function Fd() {
  const t = useT();
  const m = useMoney();
  const [amount, setAmount] = useState("100000");
  const [rate, setRate] = useState("7");
  const [years, setYears] = useState("3");
  const r = fd(num(amount), num(rate), num(years));
  return (
    <Card>
      <Inputs>
        <NumField id="fd-a" label={t("ph.tools.fd.amount")} value={amount} onChange={setAmount} />
        <NumField id="fd-r" label={t("ph.tools.yearRate")} value={rate} onChange={setRate} />
        <NumField id="fd-y" label={t("ph.tools.yearsLabel")} value={years} onChange={setYears} />
      </Inputs>
      <Result mainLabel={t("ph.tools.fd.result")} main={m.fmt(P(r.value))} rows={[{ label: t("ph.tools.gain"), value: m.fmt(P(r.gain)), cls: "text-emerald-700" }]} />
      <p className="mt-2 text-xs text-muted-foreground">{t("ph.tools.fd.note")}</p>
    </Card>
  );
}

/** "2 rupees per hundred a month" — simple interest the way it's said at home and in the market */
function Byaj() {
  const t = useT();
  const m = useMoney();
  const [amount, setAmount] = useState("10000");
  const [rate, setRate] = useState("2");
  const [months, setMonths] = useState("6");
  const a = num(amount);
  const perMonth = (a * num(rate)) / 100;
  const total = perMonth * num(months);
  return (
    <Card>
      <Inputs>
        <NumField id="by-a" label={t("ph.tools.byaj.amount")} value={amount} onChange={setAmount} />
        <NumField id="by-r" label={t("ph.tools.byaj.rate")} value={rate} onChange={setRate} hint={t("ph.tools.byaj.rateHint", { pct: Math.round(num(rate) * 12 * 100) / 100 })} />
        <NumField id="by-n" label={t("ph.tools.byaj.months")} value={months} onChange={setMonths} />
      </Inputs>
      <Result
        mainLabel={t("ph.tools.byaj.result")}
        main={m.fmt(P(total))}
        rows={[
          { label: t("ph.tools.byaj.perMonth"), value: m.fmt(P(perMonth)) },
          { label: t("ph.tools.byaj.back"), value: m.fmt(P(a + total)), cls: "text-indigo-700" },
        ]}
      />
    </Card>
  );
}

function Split() {
  const t = useT();
  const m = useMoney();
  const [amount, setAmount] = useState("1200");
  const [people, setPeople] = useState("4");
  const [tip, setTip] = useState("0");
  const n = Math.max(1, Math.round(num(people)));
  const total = num(amount) * (1 + num(tip) / 100);
  // whole rupees each; the one who paid keeps the odd paise
  const each = Math.ceil(total / n);
  const text = t("ph.tools.split.wa", { total: m.fmt(P(total)), n, each: m.fmt(P(each)) });
  return (
    <Card>
      <Inputs>
        <NumField id="sp-a" label={t("ph.tools.split.amount")} value={amount} onChange={setAmount} />
        <NumField id="sp-n" label={t("ph.tools.split.people")} value={people} onChange={setPeople} />
        <NumField id="sp-t" label={t("ph.tools.split.tip")} value={tip} onChange={setTip} />
      </Inputs>
      <Result mainLabel={t("ph.tools.split.result")} main={m.fmt(P(each))} rows={[{ label: t("ph.tools.split.total"), value: m.fmt(P(total)) }]} />
      <div className="mt-3 flex items-center gap-2">
        <WhatsAppButton text={text} label={t("ph.tools.split.send")} size="sm" />
        <span className="text-xs text-muted-foreground">
          <Calculator className="mr-1 inline size-3.5" />
          {t("ph.tools.split.hint")}
        </span>
      </div>
    </Card>
  );
}
