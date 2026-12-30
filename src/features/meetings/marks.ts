/**
 * Attendance marks waiting on this phone: kept until the server has them, so a hall without
 * internet doesn't lose who came. true = present, false = absent, null = mark taken away.
 */
export type Marks = Record<string, boolean>;
export type Waiting = Record<string, boolean | null>;

const key = (meetingId: string) => `mh:attendance:${meetingId}`;
export function readWaiting(meetingId: string): Waiting {
  try {
    const v = JSON.parse(window.localStorage.getItem(key(meetingId)) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
export function writeWaiting(meetingId: string, w: Waiting) {
  try {
    if (Object.keys(w).length) window.localStorage.setItem(key(meetingId), JSON.stringify(w));
    else window.localStorage.removeItem(key(meetingId));
  } catch {
    /* storage unavailable: kept in memory for this visit */
  }
}

/** What to show: the server's marks with this phone's own on top. */
export function withWaiting(marks: Marks, waiting: Waiting): Marks {
  const out = { ...marks };
  for (const [id, here] of Object.entries(waiting)) {
    if (here === null) delete out[id];
    else out[id] = here;
  }
  return out;
}

/** After sending `sent`: what still waits (a mark changed again meanwhile stays). */
export const afterSending = (now: Waiting, sent: Waiting): Waiting => Object.fromEntries(Object.entries(now).filter(([id, here]) => !(id in sent) || sent[id] !== here));
