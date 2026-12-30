import { todayISO } from "@/lib/format";
import { canReadOnDevice, readBillOnDevice, type OcrStage } from "./bill-ocr";
import { prepareBill } from "./bill-image";
import { findPayer, findUpiReference, isPaymentScreen, parseBillText, paymentProblem, type BillCategory } from "./bill-text";
import type { BillReading, PWallet } from "./types";

/** What a payment screenshot says. Read on the phone; the picture isn't sent anywhere. */
export interface PaymentRead extends BillReading {
  /** the 12-digit UPI reference */
  reference: string | null;
  /** who paid, when the screen says */
  payer: string | null;
  /** the screen says it failed, or hasn't gone through yet */
  problem: "failed" | "pending" | null;
}

export async function readPayment(file: File, lang: string, categories: BillCategory[], onStage?: (s: OcrStage, p: number) => void): Promise<PaymentRead | null> {
  const prepared = await prepareBill(file);
  if (!canReadOnDevice(prepared)) return null;
  const read = await readBillOnDevice(prepared, lang, onStage);
  if (!read || read.text.trim().length < 4) return null;
  const payment = isPaymentScreen(read.text);
  return {
    ...parseBillText(read.text, { today: todayISO(), categories, look: read.look }),
    reference: findUpiReference(read.text),
    payer: findPayer(read.text),
    problem: payment ? paymentProblem(read.text) : null,
  };
}

/** The wallet a payment came from: the PhonePe wallet for a PhonePe screenshot, then any UPI wallet, then a bank one. */
export function walletFor(r: Pick<BillReading, "walletKind" | "upiApp">, wallets: PWallet[]): PWallet | undefined {
  if (!r.walletKind) return undefined;
  const live = wallets.filter((w) => !w.isArchived);
  return (
    (r.walletKind === "upi" && r.upiApp ? live.find((w) => w.kind === "upi" && w.upiApp === r.upiApp) : undefined) ??
    live.find((w) => w.kind === r.walletKind) ??
    // UPI money usually sits in a bank account
    (r.walletKind === "upi" ? live.find((w) => w.kind === "bank") : undefined)
  );
}
