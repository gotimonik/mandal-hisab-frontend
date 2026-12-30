/** Shapes returned by the MandalHisab API (ids and dates arrive as strings). */

export type Role = "admin" | "manager" | "member";

export interface User {
  /** language saved on the account (notifications / pushes use it) */
  language?: "en" | "gu" | "hi" | null;
  id: string;
  name: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
  /** phone push notifications for the whole account (false = never pushed to any phone) */
  pushEnabled?: boolean;
}

export interface MyOrg {
  membershipId: string;
  role: Role;
  membershipStatus: "active" | "pending";
  memberId: string | null;
  /** pinned to the top of the person's own list */
  pinnedAt?: string | null;
  id: string;
  name: string;
  code: string;
  status: "pending" | "active" | "suspended" | "archived";
  logoUrl: string | null;
}

export interface Me {
  user: User;
  organizations: MyOrg[];
  /** pending invitations to other Mandals (shown as a banner) */
  invitations?: { id: string; role: string; organization: { _id: string; name: string }; invitedByName: string | null }[];
}

export interface ExpenseCategory {
  key: string;
  name: string;
  isActive: boolean;
}

export interface ManagerPermissions {
  canCreateLoans: boolean;
  canApproveLoans: boolean;
  canModifyInterest: boolean;
  canApproveExpenses: boolean;
  canVerifyPayments: boolean;
  canManageSchemes: boolean;
  canAccessSensitiveReports: boolean;
  canManageAccounts: boolean;
  canRecordWithdrawals: boolean;
  canDistributeInterest: boolean;
}

export interface MonthlyHaptaSettings {
  schemeId: string;
  amountPaise: number;
  dueDay: number;
  startDate: string;
}

export interface InterestSettings {
  defaultMode: "manual" | "rate";
  monthlyRate: string;
  basis: "previous_month_closing" | "hapta_contributions";
}

export interface OrgSettings {
  financialYearStartMonth: number;
  /** ISO code, e.g. INR (default), USD, GBP */
  currency: string;
  timezone: string;
  receiptPrefix: string;
  requirePaymentVerification: boolean;
  expenseApprovalThresholdPaise: number;
  reminderDaysBefore: number[];
  overdueReminderEveryDays: number;
  managerPermissions: ManagerPermissions;
  expenseCategories: ExpenseCategory[];
  /** ["cash"], or ["cash", "upi"] when UPI is on (follows `upi`) */
  paymentMethods: string[];
  /** UPI: members pay the Mandal's own UPI ID (accountId = that UPI account) */
  upi?: { enabled: boolean; accountId: string | null };
  installmentHorizonMonths: number;
  monthlyHapta: MonthlyHaptaSettings | null;
  haptaTreatment: "member_savings" | "income";
  interest: InterestSettings;
  withdrawals: { allowExceptions: boolean };
  fundLoans: {
    defaultMonthlyRate: string;
    dueDay: number;
    allowMemberRequests: boolean;
    /** upad interest: whole calendar months (default) or by the day on the Mandal's cycle of hapta due dates */
    interestBy?: "month" | "days";
    /** another member stands guarantor: not used, may be named, or must agree before upad is given */
    guarantor?: GuarantorMode;
    /** every new upad is returned in `count` equal monthly installments (with the interest) */
    installments?: { enabled: boolean; count: number; minAmountPaise?: number };
  };
  membership: { discoverable: boolean; allowJoinRequests: boolean; autoCreateMember: boolean };
  /** last month the Mandal runs (YYYY-MM), if set */
  endMonth?: string | null;
  settlement?: { startedAt: string; closedAt?: string | null; payouts: { memberId: string; netPaise: number }[] } | null;
  /** set once the paper hisab of an existing Mandal has been brought in */
  openingImport?: OpeningImportDone | null;
  /** created as an already-running Mandal: the date its registers were closed (setup still to do until openingImport is set) */
  runningSetup?: { closedOn: string } | null;
}

export interface OpeningImportDone {
  at: string;
  cutoverDate: string;
  haptaStartMonth: string;
  members: number;
  savingsPaise: number;
  upadPaise: number;
  interestDuePaise: number;
  cashPaise: number;
  mandalOwnPaise: number;
  /** the unpaid upad interest was already added to members' savings on paper */
  interestInSavings?: boolean;
  /** hapta still unpaid on paper, brought in as a due in the closing month */
  haptaDuePaise?: number;
  /** that unpaid hapta was already added to members' savings on paper */
  haptaInSavings?: boolean;
  note?: string;
}

export interface Org {
  id: string;
  name: string;
  description?: string | null;
  code: string;
  logoUrl: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  registrationNumber: string | null;
  registrationDetails: string | null;
  /** Extra English spellings admins added so people find the Mandal when searching in English. */
  nameEnglish?: string | null;
  /** Automatic English spelling of a Gujarati/Hindi name (null for English names). */
  nameEnglishSuggestion?: string | null;
  status: "pending" | "active" | "suspended" | "archived";
  statusReason: string | null;
  settings: OrgSettings;
  myRole: Role;
  myPermissions: string[];
  myMemberId: string | null;
  /** A platform admin looking at a Mandal they don't belong to: read-only. */
  platformView?: boolean;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Member {
  _id: string;
  membershipNumber: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  joiningDate: string;
  status: "active" | "inactive" | "left";
  userId?: string | null;
  notes?: string;
  /** the earlier English spelling, kept for search after a change to Gujarati / Hindi */
  nameEnglish?: string | null;
  /** haptas paid each month (default 1) */
  haptaShares?: number;
  /** unpaid hapta due so far (members list) */
  outstandingPaise?: number;
  dueInstallments?: number;
  /** upad principal still owed (members list) */
  upadPaise?: number;
  /** upad interest due and unpaid (members list) */
  upadInterestDuePaise?: number;
  upadInstallmentDuePaise?: number;
  balancePaise?: number;
  /** joined partway through: owes (or paid / was let off) the price of their shares */
  joining?: MemberJoining;
  /** left partway through: paid out and marked "left" */
  leaving?: MemberLeaving;
}

export interface MemberJoining {
  status: "due" | "paid" | "waived";
  since: string;
  at?: string;
  date?: string;
  shares?: number;
  savingsPaise?: number;
  mandalSharePaise?: number;
  totalPaise?: number;
  reason?: string;
}

export interface MemberLeaving {
  status: "in_progress" | "done";
  at?: string;
  date: string;
  shares: number;
  savingsPaise: number;
  mandalSharePaise: number;
  upadSettledPaise: number;
  netPaise: number;
  withdrawalId?: string | null;
  reason?: string;
}

export interface JoiningQuote {
  due: boolean;
  joining: MemberJoining | null;
  shares: number;
  haptaStart: string | null;
  haptaFirstMonth: string | null;
  holderShares: number;
  perShareSavingsPaise: number;
  perShareMandalPaise: number;
  perSharePaise: number;
  savingsPaise: number;
  mandalSharePaise: number;
  totalPaise: number;
}

export interface LeavingQuote {
  status: Member["status"];
  leaving: MemberLeaving | null;
  joiningDue: boolean;
  shares: number;
  holderShares: number;
  mandalOwnPaise: number;
  perShareMandalPaise: number;
  savingsPaise: number;
  mandalSharePaise: number;
  upadOwedPaise: number;
  netPaise: number;
  blockers: { key: string; label: string; amountPaise?: number; count?: number; link: string }[];
  canLeave: boolean;
}

export interface Scheme {
  _id: string;
  name: string;
  description?: string;
  startDate: string;
  endDate?: string | null;
  frequency: string;
  customInterval?: { unit: string; count: number } | null;
  dueDay?: number | null;
  amountPaise: number;
  amountMode: "fixed" | "member_specific";
  numberOfInstallments?: number | null;
  targetAmountPaise?: number | null;
  graceDays: number;
  lateFee: { enabled: boolean; type: "fixed" | "percent"; value: number; graceDays: number };
  status: "draft" | "active" | "paused" | "closed";
  amountRevisions: { effectiveFrom: string; amountPaise: number; reason?: string; createdAt: string }[];
  overrides: { sequence: number; dueDate?: string; amountPaise?: number; skip?: boolean; reason: string; createdAt: string }[];
  notes?: string;
  enrolledMembers?: number;
  duePaise?: number;
  collectedPaise?: number;
}

export interface Installment {
  _id: string;
  schemeId: string;
  memberId: string;
  sequence: number;
  periodLabel: string;
  dueDate: string;
  amountPaise: number;
  penaltyPaise: number;
  paidPaise: number;
  penaltyPaidPaise: number;
  state: string;
  stateReason?: string;
  status: string;
  outstandingPaise: number;
  schemeName?: string;
  member?: { _id: string; name: string; membershipNumber: string } | null;
}

export interface Payment {
  _id: string;
  kind: string;
  memberId?: string | null;
  payerName?: string;
  amountPaise: number;
  date: string;
  method: string;
  reference?: string;
  accountId?: string | null;
  accountName?: string | null;
  allocations: { installmentId: string; amountPaise: number; penaltyPaise: number }[];
  eventName?: string;
  notes?: string;
  status: "pending" | "verified" | "rejected" | "reversed";
  source: "staff" | "member_request";
  /** a member's report they said is hapta for the coming months (nothing was due) */
  advance?: boolean;
  /** waiting to be verified, but that hapta seems already paid; advanceFor: the month it would pay ahead */
  alreadyPaid?: { payment: { amountPaise: number; date: string; by: string | null } | null; advanceFor: string | null } | null;
  receiptId?: string;
  rejectedReason?: string;
  reversalReason?: string;
  /** the Mandal entry it made (verified / reversed payments) */
  transactionId?: string | null;
  createdAt: string;
}

export interface Account {
  _id: string;
  name: string;
  type: "cash" | "bank" | "upi" | "other";
  bankName?: string;
  accountNumberLast4?: string;
  ifsc?: string;
  upiId?: string;
  openingBalancePaise: number;
  openingDate: string;
  isActive: boolean;
  balancePaise: number;
  totalInPaise: number;
  totalOutPaise: number;
}

export interface Txn {
  _id: string;
  number: string;
  type: string;
  date: string;
  amountPaise: number;
  description: string;
  reversedBy?: string | null;
  reversalOf?: string | null;
  reason?: string;
  lines: { accountKey: string; debitPaise: number; creditPaise: number }[];
}

export interface LoanRow {
  sequence: number;
  dueDate: string;
  openingPrincipalPaise: number;
  principalDuePaise: number;
  interestDuePaise: number;
  totalDuePaise: number;
  principalPaidPaise: number;
  interestPaidPaise: number;
  penaltyPaise: number;
  penaltyPaidPaise: number;
  status: string;
  outstandingPaise?: number;
  rateApplied: string;
}

export interface LoanSummary {
  outstandingPrincipalPaise: number;
  interestChargedPaise: number;
  interestPaidPaise: number;
  interestOutstandingPaise: number;
  penaltyOutstandingPaise: number;
  overdueAmountPaise: number;
  overdueInstallments: number;
  scheduledInterestPaise: number;
  nextDue: { sequence: number; dueDate: string; amountPaise: number } | null;
}

export interface Loan {
  _id: string;
  loanNumber: string;
  memberId: string;
  purpose?: string;
  requestedPaise: number;
  approvedPaise?: number | null;
  principalPaise?: number | null;
  interestMethod: "simple" | "compound" | "flat" | "reducing_balance";
  annualRate: string;
  rateInput: { value: string; period: string };
  compoundingPerYear?: number | null;
  dayCount: string;
  tenure: number;
  repaymentFrequency: string;
  firstDueDate?: string | null;
  disbursedOn?: string | null;
  graceDays: number;
  allocationOrder: string[];
  prepaymentMode: string;
  status: "applied" | "approved" | "rejected" | "active" | "closed";
  rateHistory: { annualRate: string; effectiveFrom: string; reason?: string }[];
  schedule: LoanRow[];
  outstandingPrincipalPaise: number;
  totalInterestPaidPaise: number;
  totalPenaltyPaidPaise: number;
  totalPrincipalPaidPaise: number;
  rejectionReason?: string;
  member?: { name: string; membershipNumber: string } | null;
  summary?: LoanSummary | null;
  notes?: string;
}

export interface Receipt {
  _id: string;
  receiptNumber: string;
  sourceType: string;
  payerName: string;
  amountPaise: number;
  date: string;
  method: string;
  reference?: string;
  lines: { description: string; amountPaise: number }[];
  status: "valid" | "cancelled";
  issuedAt: string;
}

export interface Notification {
  _id: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  readAt?: string | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ savings (monthly hapta, interest, withdrawals) */

export type MemberEntryKind = "opening" | "hapta" | "interest" | "withdrawal" | "adjustment" | "reversal";

export interface MemberLedgerLine {
  _id: string;
  date: string;
  kind: MemberEntryKind;
  creditPaise: number;
  debitPaise: number;
  description: string;
  period?: string;
  balancePaise?: number;
  recordedByName: string | null;
  reversalOf?: string | null;
}

export interface MemberLedger {
  member: { _id: string; name: string; membershipNumber: string; balancePaise?: number; phone?: string };
  from: string | null;
  to: string;
  openingBalancePaise: number;
  lines: MemberLedgerLine[];
  totals: { openingCreditsPaise: number; haptaPaise: number; interestPaise: number; withdrawalsPaise: number; adjustmentsPaise: number };
  closingBalancePaise: number | null;
  currentBalancePaise: number;
}

export interface MonthRow {
  installmentId: string;
  memberId: string;
  member: { _id: string; name: string; membershipNumber: string; phone?: string } | null;
  /** hapta shares this month (3 = pays 3 × the monthly amount) */
  shares?: number;
  periodLabel: string;
  dueDate: string;
  expectedPaise: number;
  collectedPaise: number;
  outstandingPaise: number;
  status: string;
  state: string;
  lastPaymentDate: string | null;
  recordedBy: string[];
  payments: { _id: string; date: string; receiptId?: string; amountPaise: number }[];
  /** still unpaid from the months before this one (YYYY-MM months) */
  earlier?: { haptaPaise: number; haptaMonths: string[]; interestPaise: number; interestMonths: string[] };
}

export interface MonthView {
  month: string;
  from: string;
  to: string;
  scheme: { _id: string; name: string; isPrimary: boolean } | null;
  monthlyHapta: MonthlyHaptaSettings | null;
  rows: MonthRow[];
  notEnrolled: { _id: string; name: string; membershipNumber: string }[];
  summary: {
    members: number;
    expectedPaise: number;
    collectedPaise: number;
    outstandingPaise: number;
    paid: number;
    partiallyPaid: number;
    pending: number;
    overdue: number;
    waived: number;
    cashReceivedInMonthPaise: number;
    /** still unpaid from the months before this one, for everyone */
    earlierHaptaPaise?: number;
    earlierInterestPaise?: number;
    earlierMembers?: number;
  };
}

/** A month's dues (hapta and upad interest) as they stood when it ended — see the API's month-dues.service. */
export interface DueFigures {
  pendingBeforePaise: number;
  haptaDuePaise: number;
  interestDuePaise: number;
  duePaise: number;
  paidForMonthPaise: number;
  paidAheadBeforePaise: number;
  oldCollectedPaise: number;
  oldHaptaCollectedPaise: number;
  oldInterestCollectedPaise: number;
  advancePaise: number;
  pendingOfMonthPaise: number;
  pendingOldPaise: number;
  pendingAtEndPaise: number;
  pendingNowPaise: number;
}
export type MemberDues = DueFigures & { memberId: string; name: string; membershipNumber: string };
export interface MonthHistory {
  months: (DueFigures & { month: string })[];
  members: { memberId: string; name: string; membershipNumber: string; duePaise: number; paidPaise: number; pendingPaise: number; months: { month: string; duePaise: number; paidPaise: number; pendingPaise: number }[] }[];
  hasOlder: boolean;
}

export interface Withdrawal {
  _id: string;
  number: string;
  memberId: string;
  amountPaise: number;
  date: string;
  accountId: string;
  note?: string;
  balanceBeforePaise: number;
  balanceAfterPaise: number;
  exceptionReason?: string | null;
  status: "paid" | "reversed";
  reversalReason?: string;
  member?: { _id: string; name: string; membershipNumber: string } | null;
  recordedByName?: string | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ loans from the Mandal fund */

export interface FundLoan {
  _id: string;
  number: string;
  memberId: string;
  member: { _id: string; name: string; membershipNumber: string } | null;
  /** the "upad given" entry */
  transactionId?: string;
  principalPaise: number;
  outstandingPaise: number;
  monthlyRate: string;
  date: string;
  firstInterestMonth: string;
  note?: string;
  /** who stands guarantor; agreedInApp false: put down by an admin */
  guarantor?: { memberId: string; name: string; agreedInApp: boolean } | null;
  status: "active" | "closed" | "cancelled";
  cancelReason?: string;
  interestDuePaise: number;
  unpaidMonths: string[];
  interestPaidPaise: number;
  nextInterestPaise: number;
  /** the borrower's upad advance (interest paid ahead; shared by all their upads) */
  memberAdvancePaise?: number;
  /** fixed when given, in Mandals that return upad in installments */
  installmentPlan?: { count: number; amountPaise: number; firstMonth: string; basePaise?: number; returnedBeforePaise?: number } | null;
  /** where it stands against its installments now (active upads with a plan) */
  installment?: UpadInstallmentNow | null;
}

export interface UpadInstallmentNow {
  count: number;
  amountPaise: number;
  firstMonth: string;
  lastMonth: string;
  returnedPaise: number;
  duePaise: number;
  overduePaise: number;
  thisMonthPaise: number;
  paidCount: number;
  next: { sequence: number; period: string; dueDate: string; amountPaise: number } | null;
}

export interface UpadInstallmentRow {
  sequence: number;
  period: string;
  dueDate: string;
  amountPaise: number;
  paidPaise: number;
  status: "paid" | "partially_paid" | "overdue" | "due" | "upcoming";
}

export interface FundLoanList {
  items: FundLoan[];
  totals: { outstandingPaise: number; interestDuePaise: number; interestPaidPaise: number; activeLoans: number; installmentDuePaise?: number };
  defaultMonthlyRate: string;
  installments?: { enabled: boolean; count: number; minAmountPaise?: number };
  /** new upad interest by the day on the Mandal's cycle: hapta due day by month; null/absent = whole months */
  interestCycle?: { days: Record<string, number>; defaultDay: number } | null;
}

export interface FundLoanMonthRow {
  loanId: string;
  number: string;
  memberId: string;
  member: { _id: string; name: string; membershipNumber: string } | null;
  outstandingPaise: number;
  monthlyRate: string;
  thisMonth: { period: string; principalBasisPaise: number; interestPaise: number; paidPaise: number; dueDate: string } | null;
  carriedForwardPaise: number;
  carriedForwardMonths: string[];
  totalDuePaise: number;
  /** upad installment for the month (Mandals with fixed installments) */
  installment?: { count: number; amountPaise: number; thisMonthPaise: number; overduePaise: number; duePaise: number; sequence: number | null } | null;
  status: string;
}

export interface FundLoanMonth {
  month: string;
  rows: FundLoanMonthRow[];
  summary: { loans: number; interestThisMonthPaise: number; collectedThisMonthPaise: number; totalDuePaise: number };
}

export interface UpadRequest {
  _id: string;
  memberId: string;
  member?: { _id: string; name: string; membershipNumber: string; balancePaise?: number } | null;
  amountPaise: number;
  purpose?: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  availableAtRequestPaise: number;
  /** "link": asked from the member's private hisab link (no sign-in), not from the app */
  via?: "link";
  decisionReason?: string;
  decidedAt?: string | null;
  loanId?: string | null;
  createdAt: string;
  withinAvailable?: boolean;
  /** its place among the waiting requests (missing from an API not updated yet) */
  queue?: QueuePlace | null;
  guarantor?: GuarantorAsk | null;
  moved?: { from: number; to: number; reason: string; byName: string; at: string } | null;
  /** each time someone was put before it */
  passedBy?: { at: string; reason: string; byName: string }[];
}
export type GuarantorMode = "off" | "optional" | "required";
export interface GuarantorAsk {
  memberId: string;
  name: string;
  status: "asked" | "agreed" | "declined";
  /** the admin noted the answer of someone without a login */
  noted: boolean;
  /** (admin's list) they have a login, so they answer in the app themselves */
  usesApp?: boolean;
}
export interface QueuePlace {
  place: number;
  of: number;
  aheadPaise: number;
  readyNow: boolean;
  readyOn: string | null;
}
/** Money expected in the Mandal: the running total by day, if everyone pays on time. */
export interface ComingMoney {
  date: string;
  totalPaise: number;
}

export interface MyUpadRequests {
  items: UpadRequest[];
  /** the queue as a whole, for someone about to ask */
  waiting?: { count: number; askedPaise: number; coming: ComingMoney[] };
  availablePaise: number;
  /** upad already given out (part of the fund, but not cash in hand) */
  upadOutPaise?: number;
  fundPaise?: number;
  allowRequests: boolean;
  guarantorMode?: GuarantorMode;
  linked: boolean;
}

export interface UpadPaymentClaim {
  _id: string;
  memberId: string;
  member?: { _id: string; name: string; membershipNumber: string } | null;
  /** null: interest for all the member's upads at once */
  loanId: string | null;
  loanNumber: string;
  interestPaise: number;
  principalPaise: number;
  date: string;
  method: string;
  reference?: string;
  notes?: string;
  status: "pending" | "verified" | "rejected";
  rejectedReason?: string;
  createdAt: string;
  /** the admin already recorded this money with Receive */
  alreadyRecorded?: { paymentId: string; date: string; interestPaise: number; principalPaise: number; receiptId: string } | null;
}

export type RoutineKey = "collect" | "remind" | "verify" | "cash" | "summary" | "close";
/** GET /orgs/:id/month-routine */
export interface MonthRoutine {
  month: string;
  current: string;
  ended: boolean;
  empty: boolean;
  steps: { key: RoutineKey; state: "done" | "todo" | "later" }[];
  next: RoutineKey | null;
  collect: { asked: number; paid: number; leftMembers: number; leftPaise: number; duePaise: number; paidPaise: number };
  remind: { toRemind: number; names: string[]; lastAt: string | null };
  reminded: Record<string, string>;
  cash: { bookPaise: number; counted: { countedPaise: number; bookPaise: number; at: string; byName: string } | null; fresh: boolean } | null;
  summaryAt: string | null;
  close: { isClosed: boolean; ended: boolean; toVerify: number; toVerifyUpad: number; closedThrough: string | null; canClose: boolean; canReopen: boolean };
}
