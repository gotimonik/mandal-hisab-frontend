import { appsLine, site } from "@/config/site";

export type Faq = { q: string; a: string };
export type FaqGroup = { id: string; title: string; items: Faq[] };

/** Plain-text answers (also used for the FAQPage structured data). */
export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "getting-started",
    title: "Getting started",
    items: [
      { q: "What is MandalHisab?", a: "MandalHisab keeps the accounts of a Mandal, trust or community savings group: monthly hapta, members' savings, upad (loans from the fund) and interest, withdrawals, expenses, donations, a cash book and reports — in one place everyone can trust. Every account also gets Personal Hisab, a private book for your own income and spending." },
      { q: "How do I start a new Mandal?", a: "Create a free account, then choose \"Create a Mandal\". Enter its name, the monthly hapta amount and when it starts, and you're ready to add members. Depending on how registration is set up, a new Mandal may be marked pending until it's approved; you can set it up in the meantime." },
      { q: "How do I join a Mandal that already uses MandalHisab?", a: "Ask the admin for the Mandal's join code, or search for the Mandal by name after signing up, and send a request to join. You can also be invited by email or in the app — the invitation works even if you don't have an account yet." },
      { q: "Can I bring in our existing members and balances?", a: "Yes. Add members one by one or import them from a CSV file, and enter each member's opening balance so their savings passbook starts from the right amount." },
    ],
  },
  {
    id: "money",
    title: "Money & accuracy",
    items: [
      { q: "Can members pay by UPI?", a: "Yes, if the Mandal turns it on. The admin adds the Mandal's own UPI ID; members tap Pay with UPI or scan the QR code and pay from PhonePe, Google Pay, Paytm or any UPI app, then report it with the 12-digit transaction ID for the treasurer to verify. The money goes straight to the Mandal — MandalHisab never takes, holds or moves it, and doesn't take cards, net banking or payment gateways." },
      { q: "How does MandalHisab keep the numbers right?", a: "Every amount is stored to the paisa and posted to a double-entry ledger, so money in and money out always balance. Reports, the cash book and member balances all come from the same entries." },
      { q: "What happens if someone records a wrong entry?", a: "It is reversed, not edited or deleted. The reversal is recorded with a reason and the original stays in the history, so anyone checking the books can see exactly what happened." },
      { q: "Can a member pay only part of the hapta?", a: "Yes. Part payments are allowed and the rest stays due. If the same amount is recorded twice on the same day for the same member, MandalHisab asks before saving it again." },
      { q: "How is interest worked out?", a: "Interest on upad is charged at a monthly rate you choose, and interest collected can be credited to members' savings once a month — either by a rate on last month's balance or as amounts you enter — with a preview before anything is posted. Formal loans support reducing-balance (EMI), flat, simple and compound interest." },
      { q: "Which currency does it use?", a: "Indian rupees by default, shown in Indian format like ₹1,25,000. Each Mandal can choose its currency in Settings." },
    ],
  },
  {
    id: "members",
    title: "Members",
    items: [
      { q: "Do all members need to sign in?", a: "No. The treasurer can run everything. Members who want to see their own savings can be invited to sign in; they only ever see their own data." },
      { q: "What can a member see?", a: "Their savings balance and passbook, hapta paid and due, interest earned, withdrawals, receipts, statements and their upad or loans. They can also tell the treasurer \"I have paid\" and request upad." },
      { q: "Can a member see their hisab without signing in?", a: "Yes. From a member's page the admin can send a private hisab link on WhatsApp. It opens the member's own savings, upad, dues and recent entries, read-only, without any sign-in — and shows what they would get or pay if the Mandal settled today. The admin can make a new link (the old one stops working) or turn it off at any time. Anyone who has the link can open it, so send it only to that member." },
      { q: "Can members ask for upad from the hisab link?", a: "Yes, if the Mandal allows upad requests. The member enters how much and what for; the admins are told at once and approve it (which gives the upad) or reject it in the app. Nothing is given until an admin approves, a member can have one request waiting at a time, and they can take it back from the link." },
      { q: "How do I remind members on WhatsApp?", a: "Open the collection sheet and choose Send to WhatsApp group for one message with everyone's dues, or Remind one by one for each member's own message — earlier dues, this month and the total, with their private hisab link. A tick shows whom you've sent it to. Member insights also has a WhatsApp button next to each member who is behind or has upad due." },
      { q: "What is meeting mode?", a: "One screen for the meeting itself: tap who is present, take the hapta as people pay, then finish with a summary for the group. Open Meetings and tap Start meeting now." },
      { q: "Can members vote on something?", a: "Yes. The admin asks a question and each member votes with one tap on their phone. A vote can be open, where everyone sees who voted what, or secret, where members see only the totals after voting ends." },
      { q: "Can an upad have a guarantor?", a: "Yes, if the Mandal turns it on in Settings. Another member is asked in the app and agrees or says no. If they agree, they can see how much of that upad is left." },
      { q: "Who gets upad first when many people ask?", a: "Requests wait in a queue in the order they came. Members see their own place and the date when the money may be ready. The admin can move someone up; members are told and it stays in the audit log." },
      { q: "What is the meeting day sheet?", a: "One page for the end of a meeting, or any day: who paid and how much, upads given, money paid out, cash in hand at the end of the day and who still has to pay this month. Share it in the group as a picture or PDF, or print it. Find it on Meetings or Collection day." },
      { q: "What's the difference between admin, manager and member?", a: "Admins manage everything, including settings and who has access. Managers do day-to-day work such as recording collections, with permissions the admin can adjust. Members see only their own money." },
    ],
  },
  {
    id: "personal",
    title: "Personal Hisab",
    items: [
      { q: "What is Personal Hisab?", a: "Personal Hisab is a private income and expense book for your own money, inside MandalHisab. Note what you spend and receive, keep wallets for cash, bank, UPI and card, see spending by category, set monthly budgets and get reminders for rent and bills. It's separate from every Mandal." },
      { q: "Are Personal Hisab wallets real bank accounts?", a: "No. A wallet is just a name you give to where your money is — Cash, SBI account, Paytm, Credit card — so you can keep your hisab tidy and track every transaction yourself. It isn't linked to any bank, holds no money and needs no bank, UPI or card details. Its balance is simply what you've entered." },
      { q: "Who can see my Personal Hisab?", a: "Only you, unless you make a family book: that one book is seen by the people you invite, and your other books stay private. Your Mandal's admins, managers and other members can't see it, and it never appears in any Mandal's reports, cash book or backup file." },
      { q: "Do I need to be in a Mandal to use it?", a: "No. Create a free account and open Personal Hisab — no Mandal needed. If you are in a Mandal, it's in the same app under the same login." },
      { q: "Can I keep separate hisabs, like personal and office, with one login?", a: "Yes. Personal Hisab has books: tap the book's name at the top and choose New book — for example Office or Shop. Each book has its own wallets, categories, entries, budgets and reminders, and nothing mixes between them. Switch books from the same menu. You can keep up to 10 books; your Mandal money is only added to your main book." },
      { q: "Does Personal Hisab connect to my bank or UPI?", a: "No. You add entries yourself. Wallets like Bank or UPI aren't real bank accounts — just names for where you keep money. MandalHisab never asks for account numbers, never reads your bank or SMS, and never moves money." },
      { q: "Can I add spending by scanning a bill?", a: "Yes. Tap Scan a bill and take a photo, pick a screenshot (a UPI payment, for example) or a PDF, up to 5 MB. MandalHisab reads the total, date and shop right on your phone — the bill isn't sent to any AI service — suggests a category and fills in the form; you check it and save, and the bill stays attached to the entry where only you can open it. You can scan 10 bills a month for now. Clear photos of printed bills and payment screenshots read best; handwritten bills often need the amount typed in, and PDFs are kept but not read yet." },
      { q: "How do reminders and budget alerts work?", a: "Add a reminder for rent, a bill or an EMI — once, weekly, monthly or yearly — and choose how long before it's due you want to hear about it. You can also be reminded about money someone promised to give you. Turn on budget alerts to get a notification at 80% of a budget and when you go over. Notifications come on the MandalHisab app, so allow them on your phone." },
      { q: "How do savings goals work?", a: "Open Savings goals, name the goal (Diwali, gold, school fees…), say how much and, if you like, by when. A goal is kept like a wallet: money you move into it counts towards the goal, and you see how close you are and how much to save each month. The money is still yours — stop the goal any time and it stays in that wallet." },
      { q: "Can an entry repeat every month?", a: "Yes. When adding rent, a SIP, fees or salary, tick Repeat every month. You'll be reminded each month and can add it again with one tap — or skip a month." },
      { q: "Is there a yearly summary?", a: "Yes. Year summary shows the calendar year or the financial year (April–March) on one page: what came in, went out and was saved, month by month, where the money went and your goals. Share it as a picture or PDF, or print it." },
      { q: "Can my family keep one hisab together?", a: "Yes. Open Family in Personal Hisab, make a family book and send the invitation. Each person adds spending from their own phone, and everyone sees who spent how much and the home's total. Each person's own Personal Hisab stays private." },
      { q: "How is \"You can spend today\" worked out?", a: "MandalHisab takes the money you have, keeps aside what has to be paid before your next salary — bills, EMIs, your Mandal hapta — and shares the rest over the days until then. It's a guide built from what you have entered, so keep your wallets correct." },
      { q: "Can I keep track of my home or bike loan?", a: "Yes. In Loans, add what is left, the interest rate and the EMI. You see the month it ends, how much interest is still to come, and how much time and interest an extra payment saves. It's a guide: your bank's figure can differ a little." },
      { q: "Can I add spending from a UPI payment screenshot?", a: "Yes. Pick the screenshot from Google Pay, PhonePe or Paytm and the amount and date are filled in for you to check. The picture is read on your phone and isn't sent to anyone." },
      { q: "What are the money tools?", a: "Quick calculators for loan EMI, SIP, FD, byaj (interest in rupees per ₹100 a month) and splitting a bill between friends. They're estimates for your own planning, not financial advice, and nothing you type there is saved." },
      { q: "Can my Mandal hapta and upad show up in Personal Hisab?", a: "Yes, if you want. Turn on \"Add my Mandal money to Personal Hisab\" and the hapta you pay, upad you take or repay, and savings you withdraw are copied in from your Mandals automatically. Money that's really yours — hapta into your own savings, upad, withdrawals — changes your balance without counting as spending; upad interest counts as spending. It works once your Mandal's admin has linked your account to your member record. Only your own transactions are copied, and the Mandal can't see your Personal Hisab." },
    ],
  },
  {
    id: "privacy",
    title: "Privacy & security",
    items: [
      { q: "Who can see our Mandal's data?", a: "Only people who are members of your Mandal in MandalHisab, and only what their role allows. Each Mandal's data is kept separate. Our platform administrators can view a Mandal read-only for support and oversight — they can't change anything, and every visit appears in your Mandal's audit log." },
      { q: "How is my account protected?", a: "Passwords are stored only as salted hashes, repeated failed sign-in attempts are limited, and your session is kept in a secure cookie that page scripts can't read. You can sign out of every device at once from your account page." },
      { q: "Can I get our data out?", a: "Yes. Reports, statements, the cash book and more can be downloaded as CSV files or printed and saved as PDF at any time. Your Personal Hisab entries can be downloaded as CSV too." },
      { q: "Is there a record of who changed what?", a: "Yes. The audit log shows who did what and when, and sensitive actions like reversals, waivers and rejections require a reason." },
    ],
  },
  {
    id: "pricing",
    title: "Pricing",
    items: [{ q: "How much does MandalHisab cost?", a: `${site.pricing.headline}. ${site.pricing.detail}` }],
  },
  {
    id: "app",
    title: "App & languages",
    items: [
      { q: "Is there a mobile app?", a: `${appsLine()} In a browser you can also add it to your home screen so it opens from an icon.` },
      { q: "Does it work without internet?", a: "Partly. Personal Hisab works fully offline: entries are saved on your phone first and sent when you're back online. On collection day, payments you record without internet wait on the phone and are sent when the connection returns. Everything else in a Mandal is kept online so everyone sees the same numbers, so it needs a connection." },
      { q: "Can I add entries by speaking?", a: "Yes, where your phone or browser offers voice typing (Google Chrome on Android and computers does). In Personal Hisab, tap the mic and say something like \"milk 120 cash\", \"દૂધ 120 રોકડ\" or \"पेट्रोल 500 बैंक\" — the amount, category, wallet and note are filled in for you to check. On collection day, say a member's name and amount. If the microphone is blocked, allow it for the site from the lock next to the web address." },
      { q: "Which languages are available?", a: `MandalHisab is available in ${site.languages.join(", ")}. You can switch language any time.` },
      { q: "Can I use it on a computer too?", a: "Yes. The same account works on phone, tablet and computer. On a bigger screen you get a sidebar and wider tables, which is handy for reports and printing." },
    ],
  },
];
