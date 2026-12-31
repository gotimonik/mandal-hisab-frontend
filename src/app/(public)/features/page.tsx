import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Bell,
  BookOpenCheck,
  CalendarDays,
  Check,
  ClipboardList,
  Sparkles,
  FileBarChart,
  HandCoins,
  Landmark,
  Languages,
  Lock,
  PiggyBank,
  Smartphone,
  UserCircle2,
  Users,
  Wallet,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { IconChip } from "@/components/app/bits";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";
import { Container, PageHero, Section, SectionHeading } from "@/features/public/blocks";
import { site } from "@/config/site";
import { NativeRedirect } from "@/features/public/native-redirect";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/features/public/json-ld";

export const metadata = pageMeta({ title: "Features", description: "Everything MandalHisab does: hapta, savings, upad and interest, WhatsApp reminders, private hisab links, meeting day sheet, member insights, loans, cash book, reports — and Personal Hisab with a family book, a loan tracker, savings goals and udhar khata.", path: "/features" });

type Group = { id: string; tone: Tone; icon: React.ReactNode; title: string; intro: string; points: string[] };

const GROUPS: Group[] = [
  {
    id: "hapta",
    tone: "indigo",
    icon: <CalendarDays />,
    title: "Hapta & schemes",
    intro: "Set the monthly hapta once and see, month by month, who has paid and who hasn't.",
    points: [
      "Monthly hapta screen: every member's expected, collected and due amount for the month you pick",
      "Tap Collect to record cash — part payments allowed, possible double entries flagged before saving",
      "Hapta schemes that run weekly, monthly or quarterly, with members enrolled per scheme",
      "Change a period's due date or amount, skip it, or change the amount for future months only",
      "Installments can be deferred, waived or cancelled — always with a reason",
      "Pause, resume or close a scheme; set how long the Mandal runs and close & settle at the end",
      "Month summary report of who paid what, ready to print or share",
      "Collection sheet for this month or any month ahead: each member's hapta, upad interest, installment and earlier dues — share it as a picture or PDF",
      "WhatsApp reminders: one message for the group, or each member's own message one by one, with a tick for whom you've sent it to",
    ],
  },
  {
    id: "members",
    tone: "sky",
    icon: <Users />,
    title: "Members & savings",
    intro: "Each member has a savings passbook that adds up hapta, interest and withdrawals.",
    points: [
      "Member list with savings balance, search and status",
      "Add members one by one or import a CSV file",
      "Members can pay more than one hapta a month (haptas per month)",
      "Savings passbook with a running balance, opening balance and audited adjustments",
      "Member statements and dues statements, printable and downloadable as CSV",
      "Invite a member by email so they can see their own savings",
      "Private hisab link: send a member a link to their own hisab on WhatsApp — they open it without signing in, and you can renew or turn it off any time",
      "Where you stand: the hisab link shows what the member would get or pay if the Mandal settled today, including their part of the Mandal's own money",
      "Member insights: who is behind and for how many months, whose upad falls due, who hasn't paid for a long time, top savers and who never took upad — with a WhatsApp nudge by each name",
    ],
  },
  {
    id: "upad",
    tone: "orange",
    icon: <HandCoins />,
    title: "Upad & interest",
    intro: "Lend from the Mandal's fund to members, collect interest, and share it fairly.",
    points: [
      "Give upad (a loan from the Mandal's cash) at a monthly rate, with a default rate in Settings",
      "See what's lent out and how much interest is due, month by month",
      "Receive interest (oldest month first) and/or part of the upad returned, with receipts",
      "Unpaid interest from earlier months is carried forward on the monthly screen",
      "Members can request upad up to the cash available; admins approve with a rate or reject with a reason",
      "Credit interest to members' savings once a month — by rate on last month's balance or manual amounts — with a preview first",
      "Interest by days: an upad given in the middle of a hapta month is charged only for the days it was out — a Mandal setting",
      "Fixed monthly installments for an upad, if the Mandal wants them",
      "Members can ask for upad straight from their private hisab link, without signing in — the admin approves or rejects it in the app",
      "Upad queue: requests in order, with each member's place and the date when the money may be ready",
      "Guarantor: another member gives their word for an upad, asked and answered in the app — a Mandal setting",
      "Upad calculator: “If I take ₹50,000, how much a month?” — interest and installments month by month",
    ],
  },
  {
    id: "meeting",
    tone: "amber",
    icon: <ClipboardList />,
    title: "Meeting day",
    intro: "Everything the treasurer needs on the day the Mandal meets.",
    points: [
      "Meeting mode: attendance, hapta and the summary on one screen",
      "Voting: ask the members a question and they vote with one tap, openly or in secret",
      "Month routine: every month's work in one list, step by step",
      "Collection day screen: who still has to pay this month, and what has come in today by cash and UPI",
      "Say a member's name and amount — “Ramesh na 500” — in Gujarati, Hindi or English, and the right member opens with the amount filled in",
      "Keeps working when the internet drops: entries wait on the phone and are sent when it's back",
      "Meeting day sheet: who paid, upads given, money paid out, cash in hand at the end of the day and who still owes — to print or share in the group",
      "Cash count: count the notes and coins in the cash box and compare with the books",
      "Plan meetings — date, time and place — and every member is told on their phone; add minutes and photos afterwards",
      "Close a month so its entries can't be changed by mistake, and reopen it if needed",
    ],
  },
  {
    id: "loans",
    tone: "violet",
    icon: <Landmark />,
    title: "Loans with schedules",
    intro: "For Mandals that run formal loans with EMIs and repayment schedules.",
    points: [
      "Reducing-balance (EMI), flat, simple and compound interest methods",
      "Preview the full repayment schedule before submitting an application",
      "Approve, disburse and record repayments with a preview of how each payment is applied",
      "Early closure quote, rate changes and reversals of mistaken repayments",
      "Overdue tracking and loan outstanding report",
    ],
  },
  {
    id: "money-in",
    tone: "emerald",
    icon: <Banknote />,
    title: "Money in: collections, receipts & donations",
    intro: "Every rupee received is recorded once, with a receipt.",
    points: [
      "Record hapta, membership fees, event collections and other income",
      "Live preview of which dues a payment will settle",
      "Payment screenshots: pick the screenshot a member sends you and the amount, date and UPI reference are filled in",
      "Payments reported by members wait for an admin to verify, reject or reverse",
      "Numbered receipts with a print-friendly layout — save as PDF from the browser",
      "Donations with donor details and event tagging",
    ],
  },
  {
    id: "money-out",
    tone: "rose",
    icon: <Wallet />,
    title: "Money out: withdrawals & expenses",
    intro: "Pay out savings and spend the Mandal's money with checks along the way.",
    points: [
      "Withdrawals show the member's available balance before you pay",
      "Printable withdrawal voucher, and a reversal if a mistake was made",
      "Expenses with bill attachments, approval and reimbursement of out-of-pocket spending",
      "Optionally let admins approve a withdrawal above a member's balance — with a recorded reason",
    ],
  },
  {
    id: "books",
    tone: "slate",
    icon: <BookOpenCheck />,
    title: "Cash book, accounts & transactions",
    intro: "Behind every screen is a proper double-entry ledger, so the books always balance.",
    points: [
      "Cash book: opening cash, every receipt and payment, and closing cash for any period",
      "Cash in / cash out entries for anything that isn't hapta or a withdrawal",
      "Cash accounts (the cash box, the treasurer…) with opening balances, transfers and adjustments",
      "Transactions journal showing every balanced entry",
      "Corrections are reversals — history is never overwritten",
    ],
  },
  {
    id: "reports",
    tone: "violet",
    icon: <FileBarChart />,
    title: "Reports",
    intro: "Ready-made reports for meetings, audits and members.",
    points: [
      "Income & expenditure, trial balance, balance sheet, cash flow, account summary and ledger",
      "Collections, hapta, overdue dues, interest, donations, events and loans outstanding",
      "Filter by period, then download as CSV or print / save as PDF",
      "Dashboard with this month's hapta, member balances, the Mandal's fund and a 12-month chart",
    ],
  },
  {
    id: "people",
    tone: "sky",
    icon: <UserCircle2 />,
    title: "People, roles & joining",
    intro: "Admins, managers and members each see only what they should.",
    points: [
      "Three roles — admin, manager and member — with manager permissions you can adjust",
      "Join code to share; people can find your Mandal by name or code and ask to join",
      "Approve join requests as new members, with the month their hapta starts",
      "Email and in-app invitations, which also work for people without an account yet",
      "One login can belong to several Mandals",
    ],
  },
  {
    id: "self-service",
    tone: "emerald",
    icon: <PiggyBank />,
    title: "Member self-service",
    intro: "Members can check their own money without asking the treasurer.",
    points: [
      "My savings: balance, hapta paid, interest earned, withdrawals and the full passbook",
      "I have paid: tell the treasurer about a hapta, upad or other payment — the admin verifies it",
      "Request upad and follow its status",
      "Receipts, statements and loans — their own data only",
    ],
  },
  {
    id: "personal",
    tone: "emerald",
    icon: <Wallet />,
    title: "Personal Hisab",
    intro: "A private book for your own income and spending — separate from every Mandal, and seen only by you, unless you share a family book. No Mandal needed to use it, and it keeps working without internet.",
    points: [
      "Add spending, money received, or money moved between your wallets in a few taps",
      "Scan a bill: take a photo or screenshot and the amount, date, shop and category are filled in for you to check — read right on your phone, free and private. Photos, screenshots and PDFs up to 5 MB, 10 a month, kept with the entry",
      "You can spend today: one number for the day, with bills, EMIs and hapta before your next salary kept aside",
      "Loan tracker: what is left, when it ends, and how much an extra payment saves",
      "Family book: one hisab for the home, everyone adding from their own phone, with who spent how much",
      "Your week: what you spent from Monday to Sunday, and where it went",
      "Payment screenshots from Google Pay, PhonePe or Paytm fill in the spending for you, read on your own phone",
      "Wallets for cash, bank, UPI and card, each with its own balance and a total across all of them — just names to keep your hisab tidy, not real bank accounts, so no bank details are needed",
      "Categories with icons and colours — suggested from the name, in English, ગુજરાતી and हिन्दी",
      "Monthly budget overall and per category, with a notification at 80% and when you go over",
      "Reminders for rent, bills and EMIs to pay — weekly, monthly or yearly — sent as a notification at the time you choose",
      "Reminders for money someone promised to give you, with Call and WhatsApp buttons",
      "Overview of the month, spending day by day, and reports for any period, month by month",
      "Default wallet and categories so everyday entries are quicker",
      "Optional: copy your own Mandal hapta, upad and withdrawals in automatically so your balance stays right",
      "Search and filter every entry, and download them as CSV",
      "Separate books under one login — for example Personal and Office — each with its own wallets, categories, budgets and reminders",
      "Passbook for any period — every entry with the balance after it — to share as a PDF or picture, or print",
      "Say it to add: “milk 120 cash”, “દૂધ 120 રોકડ” or “पेट्रोल 500 बैंक” fills in the amount, category, wallet and note",
      "Repeat every month: rent, SIP, fees or salary come back as a reminder each month and are added again with one tap",
      "Savings goals: Diwali, gold, school fees — a target and a date, how close you are and how much to save each month",
      "Udhar khata: money lent and borrowed, person by person, with WhatsApp reminders",
      "Household hisab: milk, newspaper, maid and more — worked out day by day, with the month's bill",
      "Occasion budgets for Diwali, a wedding or a trip, compared with last time",
      "Year summary for the calendar or financial year — in, out, saved, month by month and where the money went — to share or print",
      "Money tools: EMI, SIP, FD, byaj (₹ per ₹100 a month) and split a bill",
      "Works offline: entries are saved on your phone first and sent when you're back online",
      "Start a book afresh when you want a clean slate, keeping your wallets and categories",
    ],
  },
  {
    id: "notifications",
    tone: "amber",
    icon: <Bell />,
    title: "Notifications",
    intro: "Know when something needs you.",
    points: [
      "Due-date reminders, payment confirmations, approvals and join requests",
      "Personal Hisab bill reminders, budget alerts and an optional evening reminder to write the day's hisab",
      "Admins are told at once when a member asks for upad — from the app or from their hisab link",
      "Unread count on the bell; open a notification to go straight to it",
    ],
  },
  {
    id: "languages",
    tone: "pink",
    icon: <Languages />,
    title: "Your language",
    intro: `Use MandalHisab in ${site.languages.join(", ")}.`,
    points: ["Switch language any time from the menu or the sign-in page", "Amounts in Indian format (₹1,25,000) and clear dates"],
  },
  {
    id: "phone",
    tone: "indigo",
    icon: <Smartphone />,
    title: "Made for the phone",
    intro: "Designed for the treasurer collecting cash at the meeting, with one hand.",
    points: [
      "Bottom navigation and quick actions: Collect, Receive, Give upad, Withdraw, Add member",
      "Your phone's own date pickers and dropdowns",
      "Works on desktop too, with a full sidebar and wide tables",
      "App lock with your phone's fingerprint or face",
    ],
  },
];

const SECURITY = [
  "Every request is checked on the server: what you can see and do depends on your role in that Mandal",
  "Each Mandal's data is kept separate — platform administrators can only view it, read-only, and every visit shows in the Mandal's audit log",
  "Your sign-in is kept in a secure, HttpOnly cookie that page scripts cannot read",
  "Passwords are stored only as salted hashes, and repeated sign-in attempts are rate-limited",
  "Sign out of every device at once from your account page",
  "Personal Hisab is visible only to you, and a family book only to the people you invite — no Mandal admin, manager or member can ever see it",
  "A member's private hisab link shows only that member's own hisab, read-only, and can be renewed or turned off at any time",
  "Audit log of who did what and when",
  "Mistakes are fixed with reversals, never by editing history",
  "Sensitive actions ask for confirmation and a reason",
  "Export your data as CSV whenever you want",
];

const NEW: { title: string; text: string; href: string }[] = [
  { title: "You can spend today", text: "One number for the day, with bills and hapta before your salary kept aside.", href: "#personal" },
  { title: "Loan tracker", text: "What is left of a loan, when it ends, and what an extra payment saves.", href: "#personal" },
  { title: "Family book", text: "One hisab for the home. Everyone adds their own spending.", href: "#personal" },
  { title: "Your week", text: "What you spent this week and where it went.", href: "#personal" },
  { title: "Meeting mode", text: "Attendance, hapta and the summary on one screen.", href: "#meeting" },
  { title: "Member voting", text: "Ask a question; members vote with one tap, openly or in secret.", href: "#meeting" },
  { title: "Upad queue and guarantor", text: "Requests in order, and another member's word for an upad.", href: "#upad" },
  { title: "Payment screenshots", text: "Pick a UPI screenshot and the payment is filled in for you.", href: "#money-in" },
];

export default function FeaturesPage() {
  return (
    <>
      <Breadcrumb name="Features" path="/features" />
      <NativeRedirect />
      <PageHero eyebrow="Features" title="Everything your Mandal's hisab needs, in one place" description="From the first hapta to closing and settling the Mandal — members, savings, upad, interest, loans, expenses, withdrawals, cash book and reports, accurate to the paisa. And now Personal Hisab, for your own money.">
        <div className="flex flex-wrap gap-2">
          <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "bg-gold font-bold text-gold-foreground hover:bg-gold/90")}>
            Get started free <ArrowRight />
          </Link>
          <Link href="/download" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white")}>
            Get the app
          </Link>
        </div>
      </PageHero>

      <nav aria-label="Jump to" className="no-print sticky top-[calc(4rem+env(safe-area-inset-top))] z-30 border-b border-border/60 bg-background/90 backdrop-blur-md">
        <Container className="scrollbar-none flex gap-2 overflow-x-auto py-2.5">
          {[{ id: "new", label: "What's new" }, ...GROUPS.map((g) => ({ id: g.id, label: g.title.split(/[:&]/)[0].trim() })), { id: "security", label: "Security" }].map((l) => (
            <a key={l.id} href={`#${l.id}`} className="shrink-0 rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground">
              {l.label}
            </a>
          ))}
        </Container>
      </nav>

      <Container className="pt-10 sm:pt-14">
        <section id="new" aria-labelledby="new-title" className="scroll-mt-32 rounded-3xl bg-card p-5 shadow-card ring-1 ring-foreground/[0.06] sm:p-7">
          <div className="mb-4 flex items-center gap-3">
            <IconChip brand tone="amber" size="lg">
              <Sparkles />
            </IconChip>
            <div>
              <h2 id="new-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">
                What&apos;s new
              </h2>
              <p className="text-sm text-muted-foreground">The latest additions to the Mandal and to Personal Hisab.</p>
            </div>
          </div>
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {NEW.map((n) => (
              <li key={n.title}>
                <a href={n.href} className="flex h-full flex-col gap-1 rounded-2xl bg-muted/50 p-3.5 ring-1 ring-foreground/[0.05] hover:bg-muted">
                  <span className="text-sm font-bold">{n.title}</span>
                  <span className="text-xs text-muted-foreground">{n.text}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </Container>

      <Container className="flex flex-col gap-5 py-10 sm:py-14">
        {GROUPS.map((g) => (
          <section key={g.id} id={g.id} className="grid scroll-mt-32 grid-cols-1 gap-4 rounded-3xl bg-card p-5 shadow-card ring-1 ring-foreground/[0.06] sm:p-7 lg:grid-cols-[18rem_1fr] lg:gap-8">
            <div className="flex flex-col gap-3">
              <IconChip brand tone={g.tone} size="lg">
                {g.icon}
              </IconChip>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">{g.title}</h2>
              <p className="text-sm text-muted-foreground">{g.intro}</p>
            </div>
            <ul className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {g.points.map((p) => (
                <li key={p} className="flex items-start gap-2.5 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  <span className="min-w-0">{p}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Container>

      <Section id="security" tinted>
        <SectionHeading eyebrow="Security & trust" title="Built so everyone can trust the numbers" description="A Mandal runs on trust. MandalHisab is designed so the right people see the right data, and nothing is quietly changed." />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SECURITY.map((s) => (
            <div key={s} className="flex items-start gap-3 rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/[0.06]">
              <IconChip brand tone="emerald" size="sm">
                <Lock />
              </IconChip>
              <p className="min-w-0 text-sm">{s}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <div className="bg-hero relative overflow-hidden rounded-3xl p-6 text-white shadow-lg shadow-indigo-950/20 sm:p-10">
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Ready to move your hisab off paper?</h2>
              <p className="mt-2 text-white/85">{site.pricing.headline}. Set up your Mandal in a few minutes.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "bg-gold font-bold text-gold-foreground hover:bg-gold/90")}>
                Create your Mandal
              </Link>
              <Link href="/faq" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white")}>
                Read the FAQ
              </Link>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
