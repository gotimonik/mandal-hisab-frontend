/**
 * WhatsApp without any paid service: a wa.me link opens WhatsApp (app or web) with the message
 * already typed, to that number — the admin only taps Send. No number → WhatsApp asks whom to send it to.
 */

/** "98765 43210", "+91 98765-43210", "09876543210" → "919876543210"; other countries' numbers keep their code. "" when it isn't a phone number. */
export function waNumber(phone?: string | null): string {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : "";
}

/**
 * api.whatsapp.com rather than wa.me: wa.me's redirect to WhatsApp Web / desktop breaks emoji
 * (they arrive as "�"); this address passes the text on as it is.
 */
export function waLink(phone: string | null | undefined, text: string): string {
  const n = waNumber(phone);
  return `https://api.whatsapp.com/send?${n ? `phone=${n}&` : ""}text=${encodeURIComponent(text)}`;
}
