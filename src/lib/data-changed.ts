/**
 * Something was saved: tells the Mandal's other open tabs / windows, so they show the new amounts
 * too (see components/app/live-refresh). The tab that saved refreshes itself.
 */
const NAME = "mh-data-changed";
const me = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());

let out: BroadcastChannel | null | undefined;
export function dataChanged() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  out ??= new BroadcastChannel(NAME);
  out.postMessage(me);
}

/** Calls back when another tab saved something; returns the clean-up. */
export function onDataChanged(fn: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const ch = new BroadcastChannel(NAME);
  ch.onmessage = (e) => e.data !== me && fn();
  return () => ch.close();
}
