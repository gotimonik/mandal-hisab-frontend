/**
 * Personal Hisab offline: the device's copy of the current book, the changes waiting to be sent,
 * and the sync that keeps both in step with the server.
 *
 * - Every change is made here first (it shows at once, with or without internet) and queued.
 * - sync() sends the queue in order, then pulls what changed on the server.
 * - An entry made offline gets its final id here, so it can be edited or deleted before it's sent.
 * - The server can still refuse a change (e.g. a wallet hidden on another phone): it's kept in
 *   the "not saved" list for the person to see, and the copy goes back to what the server has.
 *
 * Only Personal Hisab works this way — a Mandal's hisab is always saved straight to the server.
 */
import { useSyncExternalStore } from "react";
import { personalApi } from "@/app/actions/personal";
import type { ActionResult } from "@/lib/action-result";
import { getAll, write, STORES } from "./idb";
import { bookFromPayload, checkEntry, newObjectId, rupeesToPaise, type BookData, type EntryInput, type RawEntry, type SyncPayload } from "./model";

export interface Op {
  seq: number;
  user: string;
  bookId: string;
  kind: "create" | "update" | "delete" | "mandal";
  entryId: string;
  /** what's sent (POST / PATCH body) */
  body: Record<string, unknown> | null;
  /** the entry as it was when this change was made — for the "waiting" / "not saved" list */
  entry: RawEntry;
  at: string;
  /** the last reason it couldn't go yet (still waiting) */
  note?: string;
  /** the server refused it: kept to show, never retried */
  error?: string;
  code?: string;
}

export interface PersonalState {
  user: string | null;
  bookId: string | null;
  book: BookData | null;
  /** this book's entries (any order) */
  entries: RawEntry[];
  /** this person's waiting and refused changes, oldest first (all books) */
  ops: Op[];
  /** the copy is loaded (from this device or the server) */
  ready: boolean;
  syncing: boolean;
  online: boolean;
  /** why the last sync didn't finish (shown only when there's nothing on the device yet) */
  failed: string | null;
}

/** API answers that mean "try again later", not "this change is wrong" */
const RETRY = new Set(["UNAVAILABLE", "UNAUTHORIZED", "RATE_LIMITED", "INTERNAL", "ERROR"]);
const POINTER = "mh-ph-active";

const SERVER_STATE: PersonalState = { user: null, bookId: null, book: null, entries: [], ops: [], ready: false, syncing: false, online: true, failed: null };
let state: PersonalState = SERVER_STATE;
let entryMap = new Map<string, RawEntry>();
const listeners = new Set<() => void>();
const serverChanged = new Set<() => void>();

function set(patch: Partial<PersonalState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
function setEntries(map: Map<string, RawEntry>) {
  entryMap = map;
  set({ entries: [...map.values()] });
}

export const getPersonalState = () => state;
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
/** The device's copy of the current book; re-renders on every change. */
export function usePersonalStore(): PersonalState {
  return useSyncExternalStore(subscribe, getPersonalState, () => SERVER_STATE);
}
/** Called after changes reached the server (pages still drawn by the server refresh then). */
export function onServerChanged(cb: () => void) {
  serverChanged.add(cb);
  return () => {
    serverChanged.delete(cb);
  };
}

/* ------------------------------------------------------------------ keys and saving */

const bookKey = (user: string, bookId: string) => `${user}|${bookId}`;
const entryKey = (user: string, bookId: string, id: string) => `${user}|${bookId}|${id}`;

function readPointer(): { user: string; bookId: string } | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(POINTER) ?? "null");
    return v && typeof v.user === "string" && typeof v.bookId === "string" ? v : null;
  } catch {
    return null;
  }
}
function writePointer(v: { user: string; bookId: string } | null) {
  try {
    if (v) window.localStorage.setItem(POINTER, JSON.stringify(v));
    else window.localStorage.removeItem(POINTER);
  } catch {
    /* private mode: memory only */
  }
}

/** Writes go one after another; a failed write (no IndexedDB) leaves memory as the copy. */
let saving: Promise<unknown> = Promise.resolve();
function save(changes: Parameters<typeof write>[0]) {
  saving = saving.then(() => write(changes)).catch((e) => console.warn("[personal-offline] save", e));
  return saving;
}
const putEntries = (user: string, bookId: string, put: RawEntry[], del: string[] = []) =>
  save([{ store: STORES.entries, put: put.map((e) => ({ k: entryKey(user, bookId, e._id), e })), del: del.map((id) => entryKey(user, bookId, id)) }]);
const putBook = (b: BookData) => save([{ store: STORES.books, put: [{ k: bookKey(b.user, b.bookId), data: b }] }]);
const putOps = (put: Op[], del: number[] = []) => save([{ store: STORES.ops, put, del }]);

/* ------------------------------------------------------------------ loading */

async function load(user: string, bookId: string) {
  let book: BookData | null = null;
  let entries: RawEntry[] = [];
  let ops: Op[] = [];
  // writes still on their way first, so what's read back is current
  await saving;
  try {
    const [b, e, o] = await Promise.all([getAll<{ data: BookData }>(STORES.books, bookKey(user, bookId)), getAll<{ e: RawEntry }>(STORES.entries, `${bookKey(user, bookId)}|`), getAll<Op>(STORES.ops)]);
    book = b.find((x) => x.data.bookId === bookId)?.data ?? null;
    entries = e.map((x) => x.e);
    ops = o.filter((x) => x.user === user).sort((a, c) => a.seq - c.seq);
  } catch {
    /* nothing kept on this device */
  }
  // the same person: the waiting changes in memory are the truth (also when this device can't keep them)
  if (state.user === user) ops = state.ops;
  entryMap = new Map(entries.map((e) => [e._id, e]));
  set({ user, bookId, book, entries, ops, ready: !!book });
}

let started = false;
/** Load what this device has, then sync. Safe to call more than once. */
export function startPersonalOffline() {
  if (started || typeof window === "undefined") return;
  started = true;
  set({ online: navigator.onLine !== false });
  const p = readPointer();
  void (p ? load(p.user, p.bookId) : Promise.resolve()).then(() => syncPersonal());
}

export function setOnline(online: boolean) {
  if (state.online !== online) set({ online });
  if (online) void syncPersonal();
}

/** The person picked another book: show this device's copy of it at once, then sync. */
export async function switchBook(bookId: string) {
  if (!state.user || state.bookId === bookId) return;
  writePointer({ user: state.user, bookId });
  await load(state.user, bookId);
  void syncPersonal();
}

/** On the sign-in page: nobody should see the last person's hisab. Changes not yet sent are kept for when they sign in again. */
export async function forgetSignedOut() {
  writePointer(null);
  entryMap = new Map();
  set({ user: null, bookId: null, book: null, entries: [], ops: [], ready: false, failed: null });
  await forgetUsersExcept(null);
}

async function forgetUsersExcept(keep: string | null) {
  try {
    const [books, ops] = await Promise.all([getAll<{ k: string; data: BookData }>(STORES.books), getAll<Op>(STORES.ops)]);
    const waiting = new Set(ops.filter((o) => !o.error).map((o) => o.user));
    const users = new Set(books.map((b) => b.data.user).filter((u) => u !== keep && !waiting.has(u)));
    if (!users.size) return;
    await save([...users].flatMap((u) => [
      { store: STORES.books, clearPrefix: `${u}|` },
      { store: STORES.entries, clearPrefix: `${u}|` },
      { store: STORES.ops, del: ops.filter((o) => o.user === u).map((o) => o.seq) },
    ]));
  } catch {
    /* nothing to forget */
  }
}

/* ------------------------------------------------------------------ changes made here */

let lastSeq = 0;
const nextSeq = () => (lastSeq = Math.max(Date.now() * 1000, lastSeq + 1));
/** the change being sent right now: it can't be merged with a newer one any more */
let inFlight: number | null = null;
const open = (o: Op) => !o.error && o.seq !== inFlight;

export class EntryCheckError extends Error {
  constructor(public key: NonNullable<ReturnType<typeof checkEntry>>) {
    super(key);
  }
}

function need() {
  if (!state.user || !state.bookId || !state.book) throw new Error("Personal Hisab isn't loaded yet");
  return { user: state.user, bookId: state.bookId, book: state.book };
}

function commit(nextEntries: Map<string, RawEntry>, nextOps: Op[], changed: RawEntry[], removed: string[], opsPut: Op[], opsDel: number[]) {
  const { user, bookId } = need();
  setEntries(nextEntries);
  set({ ops: nextOps });
  void putEntries(user, bookId, changed, removed);
  void putOps(opsPut, opsDel);
  scheduleSync();
}

/** Body for POST / PATCH /me/personal/entries */
const entryBody = (v: EntryInput) => ({
  type: v.type,
  amount: v.amount,
  date: v.date,
  walletId: v.walletId,
  toWalletId: v.type === "transfer" ? v.toWalletId : null,
  categoryId: v.type === "transfer" ? null : v.categoryId,
  note: v.note?.trim() || undefined,
  billId: v.bill === undefined ? undefined : (v.bill?._id ?? null),
});

/** Add an entry (works offline). Throws EntryCheckError when it can't be saved as it is. */
export function addEntry(v: EntryInput, idempotencyKey: string): string {
  const { user, bookId, book } = need();
  const bad = checkEntry(book, v);
  if (bad) throw new EntryCheckError(bad);
  const id = newObjectId();
  const entry: RawEntry = { _id: id, type: v.type, amountPaise: rupeesToPaise(v.amount), date: v.date, walletId: v.walletId, toWalletId: v.type === "transfer" ? v.toWalletId : null, categoryId: v.type === "transfer" ? null : v.categoryId, note: v.note?.trim() || null, bill: v.bill ?? null, source: null, createdAt: new Date().toISOString() };
  const op: Op = { seq: nextSeq(), user, bookId, kind: "create", entryId: id, body: { ...entryBody(v), id, idempotencyKey }, entry, at: entry.createdAt };
  const next = new Map(entryMap).set(id, entry);
  commit(next, [...state.ops, op], [entry], [], [op], []);
  return id;
}

/** Change an entry (works offline). */
export function editEntry(id: string, v: EntryInput) {
  const { user, bookId, book } = need();
  const existing = entryMap.get(id);
  if (!existing) throw new Error("Entry not found");
  const bad = checkEntry(book, v, existing);
  if (bad) throw new EntryCheckError(bad);
  const entry: RawEntry = { ...existing, type: v.type, amountPaise: rupeesToPaise(v.amount), date: v.date, walletId: v.walletId, toWalletId: v.type === "transfer" ? v.toWalletId : null, categoryId: v.type === "transfer" ? null : v.categoryId, note: v.note?.trim() || null, bill: v.bill === undefined ? existing.bill : v.bill };
  const body = entryBody(v);
  const mine = (o: Op) => o.entryId === id && o.bookId === bookId && open(o);
  const create = state.ops.find((o) => mine(o) && o.kind === "create");
  const update = state.ops.find((o) => mine(o) && o.kind === "update");
  let ops = state.ops;
  let put: Op;
  if (create) {
    // not sent yet: send it as it is now
    put = { ...create, body: { ...body, billId: body.billId === null ? undefined : body.billId, id, idempotencyKey: create.body!.idempotencyKey }, entry };
    ops = ops.map((o) => (o.seq === create.seq ? put : o));
  } else if (update) {
    put = { ...update, body, entry };
    ops = ops.map((o) => (o.seq === update.seq ? put : o));
  } else {
    put = { seq: nextSeq(), user, bookId, kind: "update", entryId: id, body, entry, at: new Date().toISOString() };
    ops = [...ops, put];
  }
  commit(new Map(entryMap).set(id, entry), ops, [entry], [], [put], []);
}

/** An entry copied from a Mandal: only its wallet and note are the person's to change. */
export function editMandalEntry(id: string, v: { walletId: string; note?: string }) {
  const { user, bookId } = need();
  const existing = entryMap.get(id);
  if (!existing) throw new Error("Entry not found");
  const entry: RawEntry = { ...existing, walletId: v.walletId, note: v.note?.trim() || null };
  const body = { walletId: v.walletId, note: v.note?.trim() || undefined };
  const prior = state.ops.find((o) => o.entryId === id && o.bookId === bookId && o.kind === "mandal" && open(o));
  const put: Op = prior ? { ...prior, body, entry } : { seq: nextSeq(), user, bookId, kind: "mandal", entryId: id, body, entry, at: new Date().toISOString() };
  const ops = prior ? state.ops.map((o) => (o.seq === prior.seq ? put : o)) : [...state.ops, put];
  commit(new Map(entryMap).set(id, entry), ops, [entry], [], [put], []);
}

/** Delete an entry (works offline). One that was never sent just disappears. */
export function deleteEntry(id: string) {
  const { user, bookId } = need();
  const existing = entryMap.get(id);
  if (!existing) return;
  const mine = state.ops.filter((o) => o.entryId === id && o.bookId === bookId && open(o));
  const neverSent = mine.some((o) => o.kind === "create");
  const drop = new Set(mine.map((o) => o.seq));
  let ops = state.ops.filter((o) => !drop.has(o.seq));
  const put: Op[] = [];
  if (!neverSent) {
    const del: Op = { seq: nextSeq(), user, bookId, kind: "delete", entryId: id, body: null, entry: existing, at: new Date().toISOString() };
    ops = [...ops, del];
    put.push(del);
  }
  const next = new Map(entryMap);
  next.delete(id);
  commit(next, ops, [], [id], put, [...drop]);
}

/** Take a refused change off the "not saved" list. */
export function dismissOp(seq: number) {
  set({ ops: state.ops.filter((o) => o.seq !== seq) });
  void putOps([], [seq]);
}

/* ------------------------------------------------------------------ sync */

function request(op: Op): { path: string; method: "POST" | "PATCH" | "DELETE"; body?: unknown } {
  if (op.kind === "create") return { path: "/me/personal/entries", method: "POST", body: op.body };
  if (op.kind === "delete") return { path: `/me/personal/entries/${op.entryId}`, method: "DELETE" };
  return { path: `/me/personal/entries/${op.entryId}`, method: "PATCH", body: op.body };
}

function removeOps(seqs: number[]) {
  const drop = new Set(seqs);
  set({ ops: state.ops.filter((o) => !drop.has(o.seq)) });
  void putOps([], seqs);
}
function updateOp(op: Op) {
  set({ ops: state.ops.map((o) => (o.seq === op.seq ? op : o)) });
  void putOps([op]);
}
/** drop an entry from the copy (only when it's the book on screen; another book's copy is fixed on its next full sync) */
function dropEntry(op: Op) {
  if (op.user !== state.user || op.bookId !== state.bookId || !entryMap.has(op.entryId)) return;
  const next = new Map(entryMap);
  next.delete(op.entryId);
  setEntries(next);
  void putEntries(op.user, op.bookId, [], [op.entryId]);
}
/** after a refusal: the next sync of that book is a full one, so the copy matches the server again */
function needFullSync(bookId: string) {
  if (state.book && state.bookId === bookId) {
    const book = { ...state.book, serverTime: null };
    set({ book });
    void putBook(book);
  }
}

/** Send the waiting changes, oldest first. "stopped": no internet / the server is busy — try later. */
async function push(): Promise<{ result: "done" | "stopped"; sent: number }> {
  let sent = 0;
  for (;;) {
    const op = state.ops.find((o) => !o.error && o.user === state.user);
    if (!op) return { result: "done", sent };
    inFlight = op.seq;
    let res: ActionResult;
    try {
      res = await personalApi({ bookId: op.bookId, ...request(op) });
    } catch {
      return { result: "stopped", sent };
    } finally {
      inFlight = null;
    }
    // a newer change to the same entry may have replaced this one meanwhile: keep that one
    const current = state.ops.find((o) => o.seq === op.seq);
    if (res.ok || (res.code === "NOT_FOUND" && op.kind === "delete")) {
      sent++;
      if (current && current.body === op.body) removeOps([op.seq]);
      continue;
    }
    if (res.code === "NOT_FOUND") {
      // deleted elsewhere: the deletion wins
      sent++;
      removeOps(state.ops.filter((o) => o.entryId === op.entryId && o.bookId === op.bookId && !o.error).map((o) => o.seq));
      dropEntry(op);
      continue;
    }
    if (RETRY.has(res.code ?? "ERROR")) {
      if (current) updateOp({ ...current, note: res.error });
      return { result: "stopped", sent };
    }
    updateOp({ ...(current ?? op), error: res.error, code: res.code, note: undefined });
    if (op.kind === "create") dropEntry(op);
    else needFullSync(op.bookId);
  }
}

async function pull(bookId: string | null, since: string | null, ids = false): Promise<SyncPayload | null> {
  const q = new URLSearchParams();
  if (since) q.set("since", since);
  if (ids) q.set("ids", "1");
  const qs = q.toString();
  let res: ActionResult<SyncPayload>;
  try {
    res = await personalApi<SyncPayload>({ bookId, path: `/me/personal/sync${qs ? `?${qs}` : ""}`, method: "GET" });
  } catch {
    return null;
  }
  if (!res.ok) {
    set({ failed: res.error });
    return null;
  }
  return res.data;
}

async function sha1(ids: string[]): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode([...ids].sort().join(",")));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return ""; // no SubtleCrypto here: always check against the id list
  }
}

/** Put a pull into the copy. Changes still waiting to be sent win over what the server says. */
async function apply(p: SyncPayload): Promise<void> {
  const base = entryMap;
  const waiting = state.ops.filter((o) => !o.error && o.user === p.user && o.bookId === p.book.id);
  const pending = new Set(waiting.map((o) => o.entryId));
  const unsentCreates = new Set(waiting.filter((o) => o.kind === "create").map((o) => o.entryId));
  const map = new Map(entryMap);
  if (p.full) for (const id of [...map.keys()]) if (!pending.has(id)) map.delete(id);
  for (const e of p.entries) if (!pending.has(e._id)) map.set(e._id, e);

  let final = p;
  if (!p.full) {
    const known = [...map.keys()].filter((id) => !unsentCreates.has(id));
    const same = known.length === p.entryCount && (await sha1(known)) === p.entryHash;
    if (!same) {
      // something was deleted elsewhere (or this copy missed something): compare the id lists
      const q = await pull(p.book.id, p.serverTime, true);
      if (q?.ids) {
        for (const e of q.entries) if (!pending.has(e._id)) map.set(e._id, e);
        const all = new Set(q.ids);
        for (const id of [...map.keys()]) if (!all.has(id) && !unsentCreates.has(id)) map.delete(id);
        if (q.ids.some((id) => !map.has(id) && !pending.has(id))) {
          const full = await pull(p.book.id, null);
          if (full) return apply(full);
        }
        final = q;
      }
    }
  }

  // changes made on this device while the pull was on its way stay as they are
  if (entryMap !== base) {
    for (const id of new Set([...entryMap.keys(), ...base.keys()])) {
      const now = entryMap.get(id);
      if (now === base.get(id)) continue;
      if (now) map.set(id, now);
      else map.delete(id);
    }
  }
  const book = bookFromPayload(final);
  const before = entryMap;
  setEntries(map);
  set({ book, ready: true, failed: null });
  void putBook(book);
  if (final.full || p.full) {
    await save([{ store: STORES.entries, clearPrefix: `${bookKey(p.user, p.book.id)}|` }]);
    void putEntries(p.user, p.book.id, [...map.values()]);
  } else {
    const changed = [...map.values()].filter((e) => before.get(e._id) !== e);
    const removed = [...before.keys()].filter((id) => !map.has(id));
    void putEntries(p.user, p.book.id, changed, removed);
  }
}

/** Pull the book the server has chosen for this device (the person's last pick). */
async function refresh() {
  const sameUser = state.user;
  let p = await pull(null, state.book?.serverTime ?? null);
  if (!p) return;
  if (p.user !== state.user || p.book.id !== state.bookId) {
    // another person signed in, or another book was picked: switch to that copy
    writePointer({ user: p.user, bookId: p.book.id });
    await load(p.user, p.book.id);
    if (!p.full) {
      p = await pull(p.book.id, state.book?.serverTime ?? null);
      if (!p) return;
    }
  } else writePointer({ user: p.user, bookId: p.book.id });
  await apply(p);
  if (sameUser !== p.user) void forgetUsersExcept(p.user);
}

let syncing: Promise<void> | null = null;
let again = false;
/** Send what's waiting, then pull. Calls while one runs are folded into one more run. */
export function syncPersonal(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (syncing) {
    again = true;
    return syncing;
  }
  set({ syncing: true });
  const run = (async () => {
    do {
      again = false;
      if (navigator.onLine === false) break;
      const { result, sent } = await push();
      if (sent) for (const cb of serverChanged) cb();
      if (result === "stopped") break;
      await refresh();
    } while (again);
  })();
  // cleared after the run settles — also when it ends at once (offline) before this line has run
  syncing = run
    .catch((e) => console.warn("[personal-offline] sync", e))
    .finally(() => {
      syncing = null;
      set({ syncing: false });
    });
  return syncing;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** A change was made: send it shortly (a burst of edits goes together). */
function scheduleSync() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncPersonal();
  }, 400);
}
