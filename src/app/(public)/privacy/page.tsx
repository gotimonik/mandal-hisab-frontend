import Link from "next/link";
import { site } from "@/config/site";
import { Container, PageHero, Prose } from "@/features/public/blocks";
import { L, LegalUpdated } from "@/features/public/legal-draft-note";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/features/public/json-ld";

export const metadata = pageMeta({ title: "Privacy policy", description: "What information MandalHisab collects, why, who can see it, where it is stored and the choices you have.", path: "/privacy" });

export default function PrivacyPage() {
  const g = site.legal;
  const c = site.contact;
  return (
    <>
      <Breadcrumb name="Privacy policy" path="/privacy" />
      <PageHero eyebrow="Legal" title="Privacy policy" description="What we collect, why we collect it, who can see it, and the choices you have — in plain English." />
      <Container className="py-12 sm:py-16">
        <LegalUpdated />
        <Prose>
          <p>
            This policy explains how <L v={g.operator} /> (&quot;we&quot;, &quot;us&quot;), which runs {site.name} (the website at {site.url} and the {site.name} Android and iOS apps), handles personal
            data. It is written with India&apos;s Digital Personal Data Protection Act, 2023 (&quot;DPDP Act&quot;) and the Information Technology Act, 2000 and its rules in mind.
          </p>

          <h2>1. Three kinds of information</h2>
          <p>
            {site.name} is a record-keeping tool for Mandals, savings groups, trusts and similar community organizations (each a &quot;Mandal&quot;), and it also gives every account a private
            Personal Hisab for the person&apos;s own money. We handle three kinds of information:
          </p>
          <ul>
            <li>
              <b>Your account information</b>, which you give us when you sign up: your name, email address, and optionally your phone number, plus your password (stored only as a one-way hash —
              we can never see it). If you sign up or sign in with Google or Apple instead, they send us
              your name, your email address (with Apple this can be a private relay address, if you choose to hide yours) and an ID for your account with them — never your Google or Apple
              password. For Apple we also keep a token that is used only to end that sign-in when you delete your account.
            </li>
            <li>
              <b>Mandal records</b>, which a Mandal&apos;s admins and managers enter: members&apos; names, membership numbers and contact details, and the money the Mandal collects and pays out —
              hapta, savings balances, upad and loans, interest, withdrawals, donations, expenses (including photos or PDFs of bills), receipts and notes. If the Mandal accepts UPI, this also
              includes the Mandal&apos;s own UPI ID and the UPI transaction IDs (UTR) of the payments members report. It also includes upad requests — the amount and, if the
              member gives one, the purpose — whether made in the app or from the member&apos;s private hisab link; who came to a meeting, and the notes, decisions and photos an admin adds to it; the questions put to members and their votes (in a
              secret vote the others are shown only the totals); and, if the Mandal uses guarantors, who was asked to stand guarantor for an upad and their answer.
            </li>
            <li>
              <b>Your Personal Hisab</b>, which you enter for yourself: the amounts, dates, notes and categories of what you spend and receive, the names and starting balances of your wallets
              (and, for a UPI wallet, which UPI app it is),
              your budgets, savings goals (a target amount and date) and occasion budgets, and your reminders (including, if you add them, the name and phone number of someone who is to pay you).
              In the udhar khata you note the names (and, if you add them, phone numbers) of the people you lend to or borrow from and the amounts between you; in the household hisab, things
              like milk or a maid&apos;s days, with quantities and rates. If you use the loan tracker, we keep what you type about a loan: a name, its kind, what is left, the
              interest rate, the EMI and its day, and the EMIs you mark as paid — never a loan account number. For &quot;You can spend today&quot; we keep the day your salary comes. If you turn on &quot;Add my Mandal money to Personal
              Hisab&quot;, copies of your own transactions from your Mandals are added to it. If you scan a bill, we keep the photo or PDF (up to 5 MB) with the entry. The total, date and
              shop name are read off the photo on your own phone or computer — the bill is not sent to any AI or text-reading service. A payment screenshot is read the same way, and the
              picture itself is never sent to us or kept.
            </li>
          </ul>
          <p>
            For Mandal records, the Mandal decides what to record and why. In DPDP Act terms the Mandal is the &quot;data fiduciary&quot; for its members&apos; records and we act on its instructions as
            a &quot;data processor&quot;. Questions about what your Mandal has recorded about you should go to your Mandal&apos;s admin first.
          </p>
          <p>
            Your Personal Hisab is different: it belongs to you, not to any Mandal. (A family book, if you make one, is shared by the people in it: see section 4.) You decide what goes in it, you can change or delete any entry, and we process it only to provide Personal
            Hisab to you. If you add another person&apos;s name or phone number to a reminder, please do so only for your own reminders about money between you.
          </p>

          <h3>What we don&apos;t collect</h3>
          <p>
            {site.name} is for keeping hisab — a Mandal&apos;s own savings hisab, where it records cash and, if the Mandal turns it on, UPI payments made straight to the Mandal&apos;s own
            UPI ID, and your Personal Hisab, where you note your own money yourself. It does <b>not take or process payments of any kind</b>: a UPI payment goes from the member&apos;s own UPI
            app to the Mandal, and {site.name} only records it. It never connects to your bank, UPI app or SMS. So we never ask for, and never store:
          </p>
          <ul>
            <li>
              bank account numbers, IFSC codes, debit or credit card details, UPI PINs, or your own UPI ID or wallet details (the only UPI ID kept is the one a Mandal adds for itself, to be
              paid on);
            </li>
            <li>PAN, Aadhaar or any other government ID number;</li>
            <li>any payment-gateway or online-banking information.</li>
          </ul>
          <p>
            Please don&apos;t type such details into notes or other free-text fields either. In Personal Hisab, a wallet called &quot;Bank&quot; or &quot;UPI&quot; is only a name you choose
            — there is no field for an account or card number.
          </p>

          <h3>Private hisab links</h3>
          <p>
            A Mandal&apos;s admin can send a member a private link to that member&apos;s own hisab, usually on WhatsApp. The link opens the member&apos;s name, membership number, savings,
            upad, dues, a few recent entries and what they would get or pay if the Mandal settled today — read-only, without signing in. It never shows other members, phone numbers or the
            Mandal&apos;s other records. Anyone who has the link can open it, so admins should send it only to that member; the admin can make a new link (the old one stops working) or turn it
            off at any time. From the link, a member can also ask for upad; that request is stored with the Mandal&apos;s records and the Mandal&apos;s admins are notified.
          </p>

          <h2>2. What we collect automatically</h2>
          <ul>
            <li>
              <b>A sign-in cookie.</b> When you sign in we set a secure, HttpOnly cookie that keeps you signed in. Scripts on the page cannot read it. We also remember the last Mandal you opened.
            </li>
            <li>
              <b>A language cookie</b> that remembers whether you chose English, ગુજરાતી or हिन्दी.
            </li>
            <li>
              <b>A copy on your device.</b> So Personal Hisab works without internet, a copy of your book is kept in your phone&apos;s or browser&apos;s own storage, together with changes not yet
              sent. The last copy of each Mandal page you open is kept too, so you can still read it without internet, and collection-day payments recorded offline wait there until they are
              sent. Signing out removes these copies; only changes not yet sent stay, until you sign in again.
            </li>
            <li>
              <b>Personal Hisab without an account.</b> If you start without signing in, what you enter stays only on your device and is not sent to us. When you later sign in or create an
              account on that device, it moves into your account and is stored with us from then on. If you clear the app&apos;s or browser&apos;s data before that, it is lost and we can&apos;t
              bring it back. A small cookie remembers that you chose to start this way.
            </li>
            <li>
              <b>A notification ID.</b> If you allow notifications in the Android or iOS app, we keep the ID that Google or Apple gives your phone for them, so we can send yours to it. It is
              removed when you sign out on that phone.
            </li>
            <li>
              <b>Basic security logs</b>: the IP address and device/browser type used to sign in, the time of each session, and an audit log of changes made inside a Mandal (who did what, and when).
              These protect your account and the Mandal&apos;s records.
            </li>
          </ul>
          <ul>
            <li>
              <b>Google Analytics.</b> To understand how people use {site.name} — which pages are visited, roughly from which city or country, on what kind of device — we use Google
              Analytics. It sets its own cookies (named <code>_ga</code>) and sends Google the address of the page you open, your browser and device type, an approximate location, your role in the
              Mandal (admin, manager or member) and the kind of action you take — for example &quot;a payment was recorded&quot; or &quot;a member was added&quot;. It never receives names,
              emails, phone numbers, amounts, balances, notes or any other part of a Mandal&apos;s records or your Personal Hisab; page addresses are sent with internal IDs removed. You can block it with your
              browser&apos;s privacy settings, a content blocker, or Google&apos;s{" "}
              <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">
                opt-out add-on
              </a>
              ; {site.name} works the same either way.
            </li>
            <li>
              <b>Google Analytics for Firebase (Android and iOS apps).</b> Inside the apps, the same information is sent to Firebase Analytics instead of the website tag: the screen
              you open (with IDs removed), your role in the Mandal and the kind of action you take, plus installs, app opens, sessions and the app and phone software versions. It uses a
              random ID for the app installation, not the device&apos;s advertising ID — advertising-ID collection and ad personalisation are turned off. Like the website, it never
              receives names, contact details, amounts, any Mandal&apos;s records or your Personal Hisab.
            </li>
          </ul>
          <h3>Voice, contacts, app lock and sharing</h3>
          <ul>
            <li>
              <b>Voice entry.</b> When you tap the microphone, your phone or browser turns what you say into text using its own voice service — in Google Chrome and on Android this is
              Google&apos;s speech service, and on iPhone Apple&apos;s speech recognition, which may receive the audio under their own terms. {site.name} never receives or keeps the audio. In Personal Hisab the text is read on your device
              to fill in the form and is saved only if you save the entry. On collection day the text is sent to our server only to find the matching member; it isn&apos;t stored.
            </li>
            <li>
              <b>Contacts.</b> When an admin adds members&apos; phone numbers, some browsers let them pick people from the phone&apos;s contact list. We get only the names and numbers of the people
              picked, and keep them only if the admin saves them. {site.name} never reads the rest of the contact list.
            </li>
            <li>
              <b>App lock.</b> If you turn on the app lock, your fingerprint or face is checked by your phone itself. {site.name} never receives it.
            </li>
            <li>
              <b>WhatsApp and sharing.</b> Reminders, hisab links, receipts, sheets and summaries are shared by you, through WhatsApp or another app you choose on your phone. {site.name} does not
              send these messages and gives WhatsApp nothing else; what you share is then handled under that app&apos;s own terms. Pictures and PDFs of sheets and summaries are made on your
              device.
            </li>
            <li>
              <b>Money tools</b> (EMI, SIP, FD, byaj, split a bill) work only on your device. Nothing you type in them is sent or saved.
            </li>
          </ul>

          <h3>Advertising on our public website</h3>
          <p>
            To keep {site.name} free, our <b>public website pages</b> — such as the home page, features, guides, glossary and FAQ — may show ads served by <b>Google AdSense</b>. Ads are{" "}
            <b>never</b> shown on the sign-in pages, anywhere inside a Mandal once you&apos;re signed in, or inside the Android and iOS apps.
          </p>
          <ul>
            <li>
              Google and its partners use cookies (such as <code>__gads</code> and <code>__gpi</code>) or similar technology to serve ads based on your earlier visits to this and other websites, to
              limit how often you see an ad, and to measure how ads perform. Google&apos;s use of advertising cookies lets it and its partners show ads to you based on those visits.
            </li>
            <li>
              You can turn off personalised ads in Google&apos;s{" "}
              <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
                Ad Settings
              </a>
              , or opt out of some third-party vendors&apos; use of cookies at{" "}
              <a href="https://www.aboutads.info/choices" target="_blank" rel="noopener noreferrer">
                aboutads.info
              </a>
              . Read{" "}
              <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">
                how Google uses information from sites that use its services
              </a>
              .
            </li>
            <li>
              Ad partners never receive anything from inside a Mandal or your Personal Hisab: no names, contact details, amounts, balances or other records. We don&apos;t use the analytics described above to build
              advertising profiles.
            </li>
          </ul>

          <h2>3. Why we use it</h2>
          <ul>
            <li>To create and run your account and let you sign in.</li>
            <li>To provide the service: keep the Mandal&apos;s accounts, calculate balances and interest, produce receipts, statements and reports.</li>
            <li>To run your Personal Hisab: work out your balances, totals, budgets and reports, and send the reminders and budget alerts you set up.</li>
            <li>To show a member their own hisab on the private link their Mandal sends, and to pass any upad request made there to the Mandal&apos;s admins.</li>
            <li>To send service emails — email verification, password resets, invitations to join a Mandal and important notices. We don&apos;t send marketing email without your consent.</li>
            <li>To keep the service secure: rate-limiting sign-in attempts, detecting misuse and investigating problems.</li>
            <li>To meet legal obligations.</li>
          </ul>
          <p>
            <b>We never sell personal data.</b> Ads appear only on our public website pages, as described in section 2 — never inside a Mandal or in the apps.
          </p>

          <h2>4. Who can see what</h2>
          <ul>
            <li>
              <b>Members</b> see their own records: their balance, hapta, interest, withdrawals, upad, payments and receipts. They also see what the Mandal shares with everyone: meetings with
              their notes and photos, votes (who voted for what, unless the vote is secret), and the list of corrections, which shows what was changed, for whom, how much and why. A member&apos;s private hisab link shows the same kind of
              information about that one member to whoever opens the link, as described in section 1.
            </li>
            <li>
              <b>Admins and managers</b> of a Mandal see that Mandal&apos;s records, limited by the permissions of their role. They cannot see any other Mandal.
            </li>
            <li>
              <b>Your Personal Hisab</b> is visible only to you, except a <b>family book</b>: if you make one and invite people, everyone who joins sees everything in that book, with the name
              of whoever added each entry, and you can remove a person at any time. Your other books stay yours alone. No Mandal admin, manager or member can see it, and it is never included in a Mandal&apos;s reports, exports or backup
              file. It isn&apos;t shown on the platform administrators&apos; panel either; it&apos;s stored in our database and server backups like your account, and we look at it only if you
              ask us to for support, to fix a technical problem, or where the law requires it.
            </li>
            <li>
              <b>Platform administrators</b> (our staff) can approve or suspend Mandals and can view a Mandal&apos;s records, read-only, for support and oversight. They cannot change anything,
              and every visit appears in that Mandal&apos;s audit log. We access data only when needed to provide support you ask for, to fix a technical problem, to review a Mandal for
              misuse, or where the law requires it.
            </li>
          </ul>

          <h2>5. Service providers we use</h2>
          <p>We use a small number of trusted providers to run {site.name}. They process data only to provide their service to us:</p>
          <ul>
            <li>
              <b>Vercel</b> — hosts the website, the app pages and the server (API) that processes requests, and stores files you upload, such as Mandal expense bills, meeting photos and
              Personal Hisab bills, and our encrypted backups (Vercel Blob).
            </li>
            <li>
              <b>Google and Apple sign-in</b> — only if you choose to sign up or sign in with them. They confirm who you are and learn that you use {site.name}, under their own privacy
              policies. We never send them your Mandal&apos;s records or your Personal Hisab.
            </li>
            <li>
              <b>MongoDB Atlas</b> — the database, located in the Mumbai (India) region.
            </li>
            <li>
              <b>Resend</b> — sends service emails such as verification, password reset and invitations.
            </li>
            <li>
              <b>Google Analytics and Firebase</b> (Google) — measure how the website and apps are used, as described in section 2.
            </li>
            <li>
              <b>Firebase Cloud Messaging</b> (Google), and Apple&apos;s push service on iPhones — deliver notifications to the Android and iOS apps. The text of a notification passes through
              them, for example a reminder&apos;s title and amount or a budget alert.
            </li>
            <li>
              <b>Google AdSense</b> (Google) — shows ads on our public website pages, as described in section 2.
            </li>
            <li>
              <b>Your phone&apos;s or browser&apos;s voice service</b> (Google in Chrome and on Android, Apple on iPhone) — only when you use voice entry, as described in section 2. It is chosen by your device,
              not by us.
            </li>
          </ul>
          <p>Some of these providers may process data on servers outside India as part of delivering their service. Where that happens, we rely on their contractual and security commitments.</p>

          <h2>6. How we protect it</h2>
          <ul>
            <li>All traffic is encrypted with HTTPS.</li>
            <li>Passwords are stored as one-way hashes; sign-in tokens are stored only as keyed hashes.</li>
            <li>Every request is checked on the server against the user&apos;s role and Mandal, so one Mandal can never see another&apos;s data.</li>
            <li>A Mandal&apos;s financial entries are never silently edited or deleted — corrections are reversals that keep the original and a reason, recorded in the audit log. (Your Personal Hisab is yours to edit and delete freely.)</li>
          </ul>
          <p>No system is perfectly secure. If a breach affects your personal data, we will inform you and the authorities as the law requires.</p>

          <h2>7. How long we keep it</h2>
          <p>
            We keep account information while your account is active. Mandal records are kept while the Mandal uses {site.name}, because financial records must stay complete and auditable. When a
            Mandal is closed or asks us to delete its data, we delete or anonymise it within a reasonable time, except where we must keep some records to meet legal, tax or dispute-resolution
            obligations. Your Personal Hisab is kept while your account is active; entries, wallets, categories and reminders you delete are removed, and when your
            account is deleted, your Personal Hisab is deleted with it. A bill&apos;s file is deleted when you remove it from its entry or delete the entry, and a bill you scanned but never saved
            is deleted within a day. Expired sessions are removed automatically. A Mandal&apos;s audit log is kept with its records.
          </p>
          <p>
            <b>Deleting your account.</b> You can delete your account yourself, in the app or on the website, from your Account page. This removes your login, sessions, notifications and
            Personal Hisab with its bills, and ends a Sign in with Apple. A Mandal that nobody else can sign in to is deleted with it. In any other Mandal your login is removed, but your member
            record (your name, contact details, hapta, savings and upad) stays, because it is part of that Mandal&apos;s accounts; ask its admin about it. If you are the only admin of a Mandal that others use,
            make someone else an admin first. A family book you made passes to the person who has been in it longest.
          </p>
          <p>
            <b>Backups.</b> We keep encrypted backups of our database for up to 30 days, so that records can be restored if something goes wrong. Data you delete can remain in those backups until
            they expire.
          </p>

          <h2>8. Your choices and rights</h2>
          <p>Under the DPDP Act you have the right to:</p>
          <ul>
            <li>get a summary of the personal data we hold about you and how it is processed;</li>
            <li>have inaccurate or incomplete data corrected and updated (you can edit your profile yourself; your Mandal&apos;s admin can correct Mandal records);</li>
            <li>have your data erased, where we are not required to keep it (you can delete your account yourself: see section 7);</li>
            <li>withdraw consent you have given, which stops future processing based on that consent;</li>
            <li>nominate another person to exercise these rights if you die or become unable to;</li>
            <li>have your grievance addressed by our grievance officer (below), and if you are not satisfied, complain to the Data Protection Board of India.</li>
          </ul>
          <p>
            <b>Export:</b> admins can download members, statements, reports and the cash book as CSV files at any time, and members can download their own statement. <b>Sign out everywhere:</b> you
            can end all your sessions from your Account page. <b>Personal Hisab:</b> you can download your entries as a CSV file at any time, and change or delete any of them.
          </p>
          <p>
            To make a request, email <a href={`mailto:${c.email}`}>{c.email}</a>. We may need to confirm your identity first. For records about you inside a Mandal, we may pass your request to that
            Mandal&apos;s admin, who is responsible for those records.
          </p>

          <h2>9. Children</h2>
          <p>
            {site.name} accounts are meant for adults. If a Mandal records information about a person under 18 (for example, as a member whose parent manages their savings), the Mandal is
            responsible for obtaining verifiable consent from a parent or lawful guardian. We do not knowingly track or target children, and ads are never shown inside a Mandal or in the apps, where members&apos; records are.
          </p>

          <h2>10. Changes to this policy</h2>
          <p>If we change this policy in a meaningful way, we will update the date at the top and tell signed-in users in the app or by email before the change takes effect.</p>

          <h2>11. Grievance officer and contact</h2>
          <p>
            Grievance officer: <L v={g.grievanceOfficer} />
            <br />
            Email: <a href={`mailto:${g.grievanceEmail}`}>{g.grievanceEmail}</a>
            <br />
            Address: <L v={g.address} />
          </p>
          <p>
            For anything else, see <Link href="/contact">Contact us</Link>.
          </p>
        </Prose>
      </Container>
    </>
  );
}
