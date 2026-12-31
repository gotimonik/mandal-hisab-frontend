import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  BookText,
  Calculator,
  CalendarRange,
  CheckCheck,
  House,
  Landmark,
  Camera,
  CloudOff,
  HandCoins,
  Languages,
  ListPlus,
  Lock,
  Milk,
  Mic,
  MoonStar,
  PiggyBank,
  RefreshCw,
  Repeat,
  Share2,
  Sparkles,
  Tags,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { IconChip } from "@/components/app/bits";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";
import { Container } from "@/features/public/blocks";
import { GuestStartButton } from "@/features/personal/guest-start";

/**
 * Home page: Personal Hisab — first a normal day with it (when each part helps), then every feature
 * with what it does and a real moment it's useful. Keep this in step with the app (src/features/personal).
 */

const DAY: { when: string; title: string; text: string }[] = [
  { when: "7 am", title: "The milkman comes", text: "Set the usual litres once in Household hisab. Tap a day only when it was different, and the month's bill works itself out." },
  { when: "10 am", title: "Vegetables at the market", text: "Tap + and save it in two taps, or just say “vegetables 240 cash”. It goes to the right category and wallet." },
  { when: "2 pm", title: "Petrol paid by UPI", text: "Scan the UPI screenshot. The amount, date and shop are read on your phone and filled in for you to check." },
  { when: "5 pm", title: "A friend borrows ₹2,000", text: "Note it in Udhar under his name. When it's time to settle, send him the statement on WhatsApp." },
  { when: "9 pm", title: "Forgot to note something?", text: "On days you haven't written anything, a gentle reminder comes at the time you choose. Busy days stay quiet." },
  { when: "1st", title: "Rent is due", text: "A notification comes before it's due. Rent repeats every month, so you add it again with one tap." },
  { when: "30th", title: "How did the month go?", text: "See what came in, what went out and what you saved, compared with last month. Share it as a picture if you like." },
];

type Feature = { icon: React.ReactNode; tone: Tone; title: string; text: string; use: string };

const GROUPS: { title: string; lede: string; items: Feature[] }[] = [
  {
    title: "Every day",
    lede: "Noting money should take less time than paying it.",
    items: [
      { icon: <ListPlus />, tone: "indigo", title: "Add in seconds", text: "Spent, received, or moved between your own wallets. Your most-used categories come first, with the date and a note above them.", use: "A ₹20 cup of tea is as quick to note as a ₹25,000 salary." },
      { icon: <Mic />, tone: "violet", title: "Say it to add", text: "Speak in Gujarati, Hindi or English and the amount, category and wallet are filled in. On iPhone, voice works in English.", use: "Hands full at the shop? Say “petrol 500 bank” and you're done." },
      { icon: <Camera />, tone: "sky", title: "Scan a bill", text: "A photo, screenshot or PDF up to 5 MB is read on your own phone, and the bill stays with the entry. Up to 10 bills a month.", use: "Keep the receipt for that new fridge where you can find it next year." },
      { icon: <Milk />, tone: "sky", title: "Household hisab", text: "Milk, newspaper, maid, water cans. Set the usual amount once and tap only the days that were different.", use: "No arguing at month end: the two extra litres on Sunday are already counted." },
      { icon: <HandCoins />, tone: "orange", title: "Udhar khata", text: "Money you lent and borrowed, one page per person, with what's left either way. Send a statement on WhatsApp.", use: "Know exactly how much your cousin still has to return from Diwali." },
      { icon: <MoonStar />, tone: "amber", title: "Evening reminder", text: "A gentle push at the time you choose, only on days you noted nothing or when udhar is due.", use: "The day's spending gets written while you still remember it." },
      { icon: <CloudOff />, tone: "slate", title: "Works without internet", text: "Entries and bills are saved on your phone and sent as soon as you're back online.", use: "Note it in the market lane where the signal drops." },
    ],
  },
  {
    title: "Every month",
    lede: "Know where the money went, and what's left to spend.",
    items: [
      { icon: <Wallet />, tone: "emerald", title: "Wallets", text: "Cash, bank, UPI and card, each with what's left in it. They're only names to keep your hisab tidy, not real bank accounts, so no bank details are ever needed.", use: "Check how much cash is in your purse before you step out." },
      { icon: <CheckCheck />, tone: "sky", title: "You can spend today", text: "One number for the day: what you have, less the bills, EMIs and hapta before your next salary, shared over the days left.", use: "Salary comes on the 1st. On the 20th you know ₹350 a day is safe." },
      { icon: <Tags />, tone: "orange", title: "Categories with icons", text: "Groceries, fuel, rent, school fees and your own. Tap one to see its entries, its budget and the last six months.", use: "Find out what fuel really cost you this month." },
      { icon: <Target />, tone: "rose", title: "Monthly budgets", text: "A limit overall or for any category. A notification at 80% and when you go over, and how much you can spend a day for the rest of the month.", use: "With ₹3,600 left and 20 days to go, you know it's about ₹180 a day." },
      { icon: <BellRing />, tone: "amber", title: "Reminders", text: "Rent, bills and EMIs to pay, and money someone promised you. A notification on your phone just before each one.", use: "The electricity bill never gets paid late again." },
      { icon: <Repeat />, tone: "indigo", title: "Repeat every month", text: "Rent, SIP, fees or salary can repeat. You're reminded each month and add it again with one tap.", use: "Fixed monthly costs are written without typing them again." },
      { icon: <TrendingUp />, tone: "violet", title: "Reports", text: "Money in and spent for any period, month by month, with a chart. Export to CSV when you need it.", use: "Compare the last three months before a big purchase." },
      { icon: <Share2 />, tone: "pink", title: "Month card", text: "Your month as one picture: what came in, what you spent and saved, compared with last month.", use: "Share it with your family so everyone knows where the house stands." },
    ],
  },
  {
    title: "Plan and save",
    lede: "For festivals, goals and the questions that come up.",
    items: [
      { icon: <PiggyBank />, tone: "violet", title: "Savings goals", text: "Diwali, gold, school fees, a new phone. Set the amount and the date, and see how much to put away each month.", use: "₹30,000 for school fees by June becomes a simple ₹5,000 a month." },
      { icon: <Sparkles />, tone: "amber", title: "Occasion budgets", text: "Diwali, Navratri, a wedding or a trip: a budget for the days it runs, compared with what you spent last time.", use: "Spend on this year's Diwali knowing what last year's cost." },
      { icon: <CalendarRange />, tone: "emerald", title: "Year summary", text: "The whole year on one page, January to December or April to March: what came in, went out and was saved.", use: "Look back on the year in one go when you plan the next." },
      { icon: <Landmark />, tone: "indigo", title: "Loan tracker", text: "What is left of a home, bike or gold loan, when it ends, and what an extra payment saves.", use: "Got a bonus? See how many EMIs it takes off your bike loan." },
      { icon: <Calculator />, tone: "sky", title: "Money tools", text: "EMI, SIP, FD, byaj per ₹100 and splitting a bill on WhatsApp. Quick answers, nothing saved.", use: "Work out the EMI on a bike loan before you visit the showroom." },
    ],
  },
  {
    title: "Your books, your privacy",
    lede: "Set it up the way your life is, and keep it to yourself.",
    items: [
      { icon: <BookOpen />, tone: "indigo", title: "Separate books", text: "Personal, Office, Shop: more than one hisab under one login, each with its own wallets, categories, budgets and reminders.", use: "Keep the shop's money apart from the home's." },
      { icon: <House />, tone: "rose", title: "Family book", text: "One hisab for the home. Everyone adds their own spending from their own phone, and you see who spent how much.", use: "Father pays the light bill, mother buys the vegetables: one total for the house." },
      { icon: <BookText />, tone: "slate", title: "Passbook to share", text: "Every entry in a period with the balance after it. Share it as a PDF or picture on WhatsApp, or print it.", use: "Show exactly how the household money was spent." },
      { icon: <RefreshCw />, tone: "sky", title: "Mandal money, added for you", text: "If you're in a Mandal, the hapta you pay, upad you take and savings you withdraw can be copied in automatically. You can turn it off.", use: "Your balance stays right without writing Mandal money twice." },
      { icon: <Lock />, tone: "emerald", title: "Only you can see it", text: "Not your Mandal's admin, not other members. Only a family book is shared, with the people you invite. In the app, lock it with Face ID or your fingerprint.", use: "Hand someone your phone without opening your hisab to them." },
      { icon: <Languages />, tone: "pink", title: "In your language", text: "Every screen in ગુજરાતી, हिन्दी or English. Switch any time.", use: "Your parents can keep their own hisab in Gujarati." },
    ],
  },
];

export function PersonalHisabSection() {
  return (
    <section id="personal-hisab" className="scroll-mt-20 py-12 sm:py-24">
      <Container>
        {/* Intro and a day with Personal Hisab */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <p className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-sm font-semibold text-emerald-700">
              <PiggyBank className="size-4" /> New in MandalHisab
            </p>
            <h2 className="mt-4 text-[2rem] leading-[1.05] font-extrabold text-balance sm:text-5xl">Personal Hisab: your own money, every day.</h2>
            <p className="mt-4 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg">
              A private book for what you spend and receive, right next to your Mandal. Note it as it happens, and by the end of the month you know where every rupee went. You don&apos;t need to be in a Mandal to use it.
            </p>
            <p className="mt-5 flex max-w-xl items-start gap-2.5 rounded-2xl bg-emerald-500/[0.07] p-3.5 text-sm ring-1 ring-emerald-500/15">
              <Lock className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <span>
                <b className="font-semibold">Private to you.</b> Wallets are only names for your own tracking. No bank details, no money moves through us.
              </span>
            </p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <GuestStartButton className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-2xl bg-forest px-5 text-base font-semibold text-white hover:bg-forest/90 [&_svg]:text-gold")}>
                Start now, no sign-up <ArrowRight />
              </GuestStartButton>
              <Link href="/register" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-12 rounded-2xl px-5 text-base")}>
                Create an account
              </Link>
            </div>
            <p className="mt-3 max-w-xl text-sm text-muted-foreground">
              Without an account, your hisab is kept on this phone. Create an account whenever you like and everything you&apos;ve noted moves into it, safe if you change or lose your phone.{" "}
              <Link href="/guides/personal-hisab-track-your-own-money" className="font-medium text-foreground underline underline-offset-4 [.native-app_&]:hidden">
                Read the guide
              </Link>
            </p>
          </div>

          <div className="bg-hero relative overflow-hidden rounded-[1.75rem] p-5 sm:p-8">
            <div aria-hidden className="bg-ledger-lines pointer-events-none absolute inset-0" />
            <div className="relative">
              <h3 className="font-display text-xl font-bold tracking-tight sm:text-2xl">A day with Personal Hisab</h3>
              <p className="mt-1 text-sm text-white/60">Where it fits into an ordinary day, and the month around it.</p>
              <ol className="relative mt-6">
                <span aria-hidden className="absolute top-2 bottom-2 left-[3.55rem] w-px bg-white/15" />
                {DAY.map((d) => (
                  <li key={d.title} className="relative flex gap-4 pb-5 last:pb-0">
                    <span className="font-display w-11 shrink-0 pt-0.5 text-right text-sm font-bold text-gold tabular-nums">{d.when}</span>
                    <span aria-hidden className="relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full bg-gold" />
                    <div className="min-w-0">
                      <p className="font-semibold">{d.title}</p>
                      <p className="mt-0.5 text-sm text-pretty text-white/65">{d.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        {/* Every feature, grouped by when you'd use it */}
        <div className="mt-14 sm:mt-20">
          <h3 className="font-display max-w-2xl text-2xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl">Everything in Personal Hisab</h3>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-lg">Each feature, what it does, and a moment it helps.</p>
          <div className="mt-8 flex flex-col gap-10 sm:mt-10 sm:gap-14">
            {GROUPS.map((g) => (
              <div key={g.title} className="grid grid-cols-1 gap-4 lg:grid-cols-[14rem_1fr] lg:gap-10">
                <div className="lg:pt-4">
                  <h4 className="font-display text-lg font-bold tracking-tight">{g.title}</h4>
                  <p className="mt-0.5 text-sm text-muted-foreground">{g.lede}</p>
                </div>
                <ul className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                  {g.items.map((f) => (
                    <li key={f.title} className="flex gap-3.5 border-t border-foreground/[0.08] py-4">
                      <IconChip brand tone={f.tone}>{f.icon}</IconChip>
                      <div className="min-w-0">
                        <p className="font-bold">{f.title}</p>
                        <p className="mt-1 text-sm text-pretty text-muted-foreground">{f.text}</p>
                        <p className="mt-2 border-l-2 border-gold pl-2.5 text-sm text-pretty text-foreground/85">{f.use}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
