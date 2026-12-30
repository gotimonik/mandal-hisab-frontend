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
 *
 * Without an account ("guest", from the home page or the sign-in page): the same copy and queue,
 * on this device only — nothing is sent. When the person signs in or creates an account, the
 * queued changes are moved to them (claimGuest) and sent with the next sync.
 */
import { useSyncExternalStore } from "react";
import { personalApi } from "@/app/actions/personal";
import { scanPersonalBill, selectBook } from "@/app/actions/api";
import type { PBill } from "../types";
import { billForm, dropBill, isLocalBill } from "./bills";
import { todayISO } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import { getAll, write, STORES } from "./idb";
import { bookFromPayload, checkEntry, newObjectId, rupeesToPaise, type BookData, type EntryInput, type RawEntry, type SyncPayload } from "./model";
import { applyBookRequest, applyRequest, newBookData, type Body, type BookList, type MsgKey } from "./local";
import { keptBill } from "./bills";
import { canChange } from "../family-rules";

/** The "user" of a hisab kept on this device without an account. */
export const GUEST = "guest";
/** The cookie that lets a visitor without an account into Personal Hisab (src/proxy.ts). */
export const GUEST_COOKIE = "mh_guest";
/** Personal Hisab is running without an account on this device. */
export const isGuest = () => state.user === GUEST;

export interface Op {
  seq: number;
  user: string;
  bookId: string;
  /** entry changes, or "req": anything else in Personal Hisab (wallets, categories, settings, reminders, books) */
  kind: "create" | "update" | "delete" | "mandal" | "req";
  /** the entry it is about ("" for a request that makes none) */
  entryId: string;
  /** what's sent (POST / PATCH body) */
  body: Record<string, unknown> | null;
  /** the entry as it was when this change was made — for the "waiting" / "not saved" list */
  entry?: RawEntry;
  /** kind "req": the API call */
  req?: { path: string; method: "POST" | "PATCH" | "DELETE" };
  /** kind "req": what it changes, for the list ("Paytm", "House rent" …) */
  title?: string;
  amountPaise?: number;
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
  /** all of this person's books */
  books: BookList | null;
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

const SERVER_STATE: PersonalState = { user: null, bookId: null, book: null, books: null, entries: [], ops: [], ready: false, syncing: false, online: true, failed: null };
let state: PersonalState = SERVER_STATE;
let entryMap = new Map<string, RawEntry>();
const listeners = new Set<() => void>();
const serverChanged = new Set<() => void>();

/** The hisab without an account as it was when the store moved on (for devices that keep nothing: claimGuest uses it). */
let guestStash: { book: BookData | null; books: BookList | null; ops: Op[]; entries: RawEntry[] } | null = null;

function set(patch: Partial<PersonalState>) {
  if (state.user === GUEST && "user" in patch && patch.user !== GUEST) guestStash = { book: state.book, books: state.books, ops: state.ops, entries: [...entryMap.values()] };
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
const booksKey = (user: string) => `${user}|#books`;
const putBooks = (user: string, list: BookList) => save([{ store: STORES.books, put: [{ k: booksKey(user), list }] }]);

/** Messages for changes the device refuses, in the person's language (set by <PersonalOffline>). */
let tr: (key: MsgKey) => string = (k) => k;
export function setTranslator(fn: (key: MsgKey) => string) {
  tr = fn;
}

/* ------------------------------------------------------------------ loading */

/** Books seen this visit, for devices that can't keep anything (private modes): switching back still works. */
const memory = new Map<string, { book: BookData; entries: Map<string, RawEntry> }>();
function remember() {
  if (state.user && state.bookId && state.book) memory.set(bookKey(state.user, state.bookId), { book: state.book, entries: entryMap });
}

async function load(user: string, bookId: string) {
  let book: BookData | null = null;
  let entries: RawEntry[] = [];
  let ops: Op[] = [];
  let books: BookList | null = state.user === user ? state.books : null;
  // writes still on their way first, so what's read back is current
  await saving;
  try {
    const [b, e, o, l] = await Promise.all([getAll<{ data: BookData }>(STORES.books, bookKey(user, bookId)), getAll<{ e: RawEntry }>(STORES.entries, `${bookKey(user, bookId)}|`), getAll<Op>(STORES.ops), getAll<{ list: BookList }>(STORES.books, booksKey(user))]);
    book = b.find((x) => x.data?.bookId === bookId)?.data ?? null;
    if (!books) books = l[0]?.list ?? null;
    entries = e.map((x) => x.e);
    ops = o.filter((x) => x.user === user).sort((a, c) => a.seq - c.seq);
  } catch {
    /* nothing kept on this device */
  }
  // the same person: the waiting changes in memory are the truth (also when this device can't keep them)
  if (state.user === user) ops = state.ops;
  const mem = memory.get(bookKey(user, bookId));
  if (!book && mem) {
    book = mem.book;
    entries = [...mem.entries.values()];
  }
  entryMap = new Map(entries.map((e) => [e._id, e]));
  if (book && !book.reminderDocs) book = { ...book, reminderDocs: [] };
  set({ user, bookId, book, books: books ? { ...books, activeId: bookId } : null, entries, ops, ready: !!book });
}

let started: false | "user" | "guest" = false;
/** Load what this device has, then sync. Safe to call more than once. `guest`: no account — this device only. */
export function startPersonalOffline(opts: { guest?: boolean } = {}) {
  if (typeof window === "undefined") return;
  // a screen kept for use without an account, opened offline by someone signed in on this device
  // (they never chose "without an account"): their own book, as usual
  if (opts.guest && !document.cookie.includes(`${GUEST_COOKIE}=`)) {
    const p = readPointer();
    if (p && p.user !== GUEST) opts = {};
  }
  if (opts.guest) {
    if (started === "guest") return;
    // without an account from now on: when back online, Personal Hisab opens the same way (src/proxy.ts)
    if (!document.cookie.includes(`${GUEST_COOKIE}=`)) document.cookie = `${GUEST_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    started = "guest";
    set({ online: navigator.onLine !== false });
    void startGuest();
    return;
  }
  if (started === "user") return;
  started = "user";
  set({ online: navigator.onLine !== false });
  const asked = takeAskedBook();
  let p = readPointer();
  if (p && p.user !== GUEST && asked) p = { user: p.user, bookId: asked };
  void (p ? load(p.user, p.bookId) : Promise.resolve()).then(() => syncPersonal());
}

/**
 * A link for one book (a notification from "Office", a family book just joined: /personal?book=…):
 * src/proxy.ts leaves the book in a short-lived cookie, and this device goes to it once.
 */
function takeAskedBook(): string | null {
  const id = /(?:^|; )mh_open_book=([a-f0-9]{24})(?:;|$)/.exec(document.cookie)?.[1] ?? null;
  if (id) document.cookie = "mh_open_book=; path=/; max-age=0";
  return id;
}
/** The same, for a link opened while Personal Hisab is already running. */
export function openAskedBook() {
  if (started !== "user" || !state.user) return;
  const id = takeAskedBook();
  if (id) void switchBook(id);
}

/** No account: open this device's hisab, or start one (a main book with the usual wallets and categories). */
async function startGuest() {
  const p = readPointer();
  if (p?.user === GUEST) {
    await load(GUEST, p.bookId);
    if (state.book) return;
  }
  const kept = await getAll<{ list: BookList }>(STORES.books, booksKey(GUEST)).catch(() => []);
  const id = kept[0]?.list?.activeId;
  if (id) {
    writePointer({ user: GUEST, bookId: id });
    await load(GUEST, id);
    if (state.book) return;
  }
  const nid = newObjectId();
  const made = newBookData(GUEST, nid, "Personal", "");
  const book: BookData = { ...made.book, isMain: true };
  const books: BookList = { activeId: nid, max: 1, books: [{ _id: nid, name: book.name, isMain: true }] };
  entryMap = new Map();
  set({ user: GUEST, bookId: nid, book, books, entries: [], ops: [], ready: true, failed: null });
  writePointer({ user: GUEST, bookId: nid });
  void putBook(book);
  void putBooks(GUEST, books);
}

/** "Start afresh" without an account: everything on this device goes, and a new empty book starts. */
export async function resetGuest() {
  if (!isGuest()) return;
  const ops = await getAll<Op>(STORES.ops).catch(() => []);
  await save([
    { store: STORES.books, clearPrefix: `${GUEST}|` },
    { store: STORES.entries, clearPrefix: `${GUEST}|` },
    { store: STORES.bills, clearPrefix: `${GUEST}|` },
    { store: STORES.ops, del: ops.filter((o) => o.user === GUEST).map((o) => o.seq) },
  ]);
  memory.clear();
  writePointer(null);
  entryMap = new Map();
  set({ user: null, bookId: null, book: null, books: null, entries: [], ops: [], ready: false });
  await startGuest();
}

/** Someone without an account who has noted something on this device (shown on the sign-in page). */
export async function guestHasData(): Promise<boolean> {
  try {
    return (await getAll<Op>(STORES.ops)).some((o) => o.user === GUEST && !o.error);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ guest → account */

const claimedListeners = new Set<(where: { book: string | null }) => void>();
/** Told when this device's hisab without an account has been moved to the person (book: its new book's name, or null for the main book). */
export function onGuestClaimed(cb: (where: { book: string | null }) => void) {
  claimedListeners.add(cb);
  return () => {
    claimedListeners.delete(cb);
  };
}

/** Swap ids in a queued change (the device's starter wallets and categories → the account's own). */
function retag(op: Op, user: string, bookId: string, map: Map<string, string>): Op {
  let text = JSON.stringify(op);
  for (const [from, to] of map) text = text.split(from).join(to);
  return { ...(JSON.parse(text) as Op), user, bookId };
}

let claiming = false;
/**
 * Signed in, and this device has a hisab made without an account: its queued changes become this
 * person's and go with the next sync. An empty main book takes them (the device's starter wallets
 * and categories are matched to the account's by their key); otherwise they become a book of
 * their own ("From this phone"), so nothing already in the account is changed.
 */
async function claimGuest(user: string): Promise<boolean> {
  if (claiming || user === GUEST || !state.book || !state.books || state.user !== user) return false;
  claiming = true;
  let moved: Op[] = [];
  try {
    await saving;
    const read = async <T,>(store: Parameters<typeof getAll>[0], prefix?: string) => getAll<T>(store, prefix).catch(() => [] as T[]);
    const [allOps, lists, kept] = await Promise.all([read<Op>(STORES.ops), read<{ list: BookList }>(STORES.books, booksKey(GUEST)), read<{ data?: BookData }>(STORES.books, `${GUEST}|`)]);
    // this device's storage first; what this visit still holds in memory when it keeps nothing
    const stash = guestStash;
    let guestOps = allOps.filter((o) => o.user === GUEST && !o.error);
    if (!guestOps.length && stash) guestOps = stash.ops.filter((o) => o.user === GUEST && !o.error);
    guestOps = [...guestOps].sort((a, b) => a.seq - b.seq);
    const activeId = lists[0]?.list?.activeId ?? stash?.books?.activeId;
    const guestBook = kept.map((x) => x.data).find((d) => d && d.user === GUEST && (!activeId || d.bookId === activeId)) ?? stash?.book ?? null;
    guestStash = null;
    if (!guestOps.length && !kept.length) return false;
    if (guestOps.length && guestBook) {
      const list = state.books;
      const main = list.books.find((b) => b.isMain)?._id ?? user;
      const mainEmpty = state.bookId === main && entryMap.size === 0 && !state.ops.some((o) => o.user === user && !o.error);
      const room = list.books.length < list.max;
      let bookName: string | null = null;
      if (mainEmpty || !room) {
        // into the main book: the device's starter wallets and categories are the account's own
        const map = new Map<string, string>([[guestBook.bookId, main]]);
        if (state.bookId === main) {
          for (const w of guestBook.wallets) {
            const own = w.key ? state.book.wallets.find((x) => x.key === w.key) : undefined;
            if (own) map.set(w._id, own._id);
          }
          for (const c of guestBook.categories) {
            const own = c.key ? state.book.categories.find((x) => x.key === c.key && x.kind === c.kind) : undefined;
            if (own) map.set(c._id, own._id);
          }
        }
        moved = guestOps.map((o) => retag(o, user, main, map));
      } else {
        // a book of its own, made on the server with the ids this device already uses
        const taken = (n: string) => list.books.some((b) => b.name.trim().toLocaleLowerCase() === n.toLocaleLowerCase());
        const base = tr("guestBook");
        let name = base;
        for (let i = 2; taken(name); i++) name = `${base} ${i}`;
        bookName = name;
        const starter = {
          wallets: Object.fromEntries(guestBook.wallets.filter((w) => w.key).map((w) => [w.key, w._id])),
          categories: Object.fromEntries(guestBook.categories.filter((c) => c.key).map((c) => [c.key, c._id])),
        };
        const create: Op = { seq: guestOps[0].seq - 1, user, bookId: main, kind: "req", entryId: "", body: { id: guestBook.bookId, name, starter }, req: { path: "/me/personal/books", method: "POST" }, title: name, at: new Date().toISOString() };
        moved = [create, ...guestOps.map((o) => ({ ...o, user, bookId: guestBook.bookId }))];
        const next: BookList = { ...list, books: [...list.books, { _id: guestBook.bookId, name, isMain: false }] };
        set({ books: next });
        void putBooks(user, next);
        // its copy, so it opens straight away (the next sync of that book replaces it with the server's)
        const stored = await read<{ e: RawEntry }>(STORES.entries, `${bookKey(GUEST, guestBook.bookId)}|`);
        const entries = stored.length ? stored : (stash?.entries ?? []).map((e) => ({ e }));
        await save([
          { store: STORES.books, put: [{ k: bookKey(user, guestBook.bookId), data: { ...guestBook, user, isMain: false, name, serverTime: null } }] },
          { store: STORES.entries, put: entries.map((x) => ({ k: entryKey(user, guestBook.bookId, x.e._id), e: x.e })) },
        ]);
      }
      // bills kept on this device go with their entries
      const bills = new Set(moved.flatMap((o) => [o.body?.billId, o.body?.localBill]).filter((b): b is string => typeof b === "string" && b.startsWith("local-")));
      for (const id of bills) {
        const b = await keptBill(GUEST, id);
        if (b) await save([{ store: STORES.bills, put: [{ ...b, k: `${user}|${id}`, user }] }]);
      }
      set({ ops: [...state.ops, ...moved].sort((a, b) => a.seq - b.seq) });
      await save([{ store: STORES.ops, put: moved }]);
      for (const cb of claimedListeners) cb({ book: bookName });
    }
    // the copy without an account isn't needed any more (its queued changes now belong to the person)
    await save([
      { store: STORES.books, clearPrefix: `${GUEST}|` },
      { store: STORES.entries, clearPrefix: `${GUEST}|` },
      { store: STORES.bills, clearPrefix: `${GUEST}|` },
      { store: STORES.ops, del: allOps.filter((o) => o.user === GUEST && o.error).map((o) => o.seq) },
    ]);
  } catch (e) {
    console.warn("[personal-offline] claim", e);
  } finally {
    claiming = false;
  }
  return moved.length > 0;
}

export function setOnline(online: boolean) {
  if (state.online !== online) set({ online });
  if (online) void syncPersonal();
}

/** The person picked another book: show this device's copy of it at once, then sync. */
export async function switchBook(bookId: string) {
  if (!state.user || state.bookId === bookId) return;
  remember();
  writePointer({ user: state.user, bookId });
  await load(state.user, bookId);
  await rememberOnServer();
  void syncPersonal();
}

/** The server remembers this device's book too (for bills and anything it draws); offline that waits for the next sync. */
let cookieStale = false;
/** the book the server was last told about */
let cookieBook: string | null = null;
async function rememberOnServer() {
  if (isGuest()) return;
  const main = state.books?.books.find((b) => b.isMain)?._id ?? state.user;
  if (!state.bookId || !main) return;
  try {
    const id = state.bookId;
    await selectBook(id, main);
    cookieBook = id;
    cookieStale = false;
  } catch {
    cookieStale = true;
  }
}

/** On the sign-in page: nobody should see the last person's hisab. Changes not yet sent are kept for when they sign in again. */
export async function forgetSignedOut() {
  writePointer(null);
  // the last person's reminders don't ring on this phone any more
  void import("../local-reminders").then((m) => m.cancelLocalReminders()).catch(() => {});
  // and the Personal Hisab pages the service worker kept (they show the person's name)
  try {
    window.localStorage.removeItem("mh-sw-warmed-2");
    navigator.serviceWorker?.controller?.postMessage({ type: "forget" });
    if (typeof caches !== "undefined") void caches.delete("mh-personal-pages-v1");
  } catch {
    /* nothing kept */
  }
  entryMap = new Map();
  set({ user: null, bookId: null, book: null, books: null, entries: [], ops: [], ready: false, failed: null });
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
      { store: STORES.bills, clearPrefix: `${u}|` },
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
  const entry: RawEntry = { _id: id, type: v.type, amountPaise: rupeesToPaise(v.amount), date: v.date, walletId: v.walletId, toWalletId: v.type === "transfer" ? v.toWalletId : null, categoryId: v.type === "transfer" ? null : v.categoryId, note: v.note?.trim() || null, bill: v.bill ?? null, source: null, by: user, createdAt: new Date().toISOString() };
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
  // udhar's wallet entries are changed on the Udhar page
  if (existing.udhar || !canChange(existing, book.family, user)) throw new Error("Entry not found");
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
  const { user, bookId, book } = need();
  const existing = entryMap.get(id);
  if (!existing || existing.udhar || !canChange(existing, book.family, user)) return; // udhar's wallet entries go from the Udhar page
  // (an entry made by a request — a reminder marked paid — is deleted after that request goes)
  const mine = state.ops.filter((o) => o.entryId === id && o.bookId === bookId && o.kind !== "req" && open(o));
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

type Result = { ok: true; data: unknown } | { ok: false; error: string };

/**
 * Any other Personal Hisab change (wallets, categories, budgets, default picks, reminders,
 * books), given as the API takes it: checked and made on this device at once, then sent.
 * Works offline. Answers like the API (ok + data, or a message to show).
 */
export function personalRequest(req: { path: string; method?: "POST" | "PATCH" | "DELETE"; body?: Body }): Result {
  const method = req.method ?? "POST";
  if (req.path.startsWith("/me/personal/books")) return bookRequest({ ...req, method });
  const { user, bookId, book } = need();
  const r = applyRequest({ book, entries: state.entries }, { path: req.path, method, body: req.body }, todayISO());
  if (!r.ok) return { ok: false, error: tr(r.error) };
  if (r.addEntry) r.addEntry = { ...r.addEntry, by: user };
  const op: Op = { seq: nextSeq(), user, bookId, kind: "req", entryId: r.addEntry?._id ?? "", body: r.body, req: { path: req.path, method }, title: r.title, amountPaise: r.amountPaise, at: new Date().toISOString() };
  set({ book: r.book, ops: [...state.ops, op] });
  void putBook(r.book);
  void putOps([op]);
  if (r.addEntry || r.dropEntryIds?.length) {
    const next = new Map(entryMap);
    if (r.addEntry) next.set(r.addEntry._id, r.addEntry);
    for (const id of r.dropEntryIds ?? []) next.delete(id);
    setEntries(next);
    void putEntries(user, bookId, r.addEntry ? [r.addEntry] : [], r.dropEntryIds ?? []);
  }
  scheduleSync();
  return { ok: true, data: r.data ?? {} };
}

/** personalRequest with the API's answer shape, for forms written for apiMutate. */
export async function localMutate<T = unknown>(req: { path: string; method?: "POST" | "PATCH" | "DELETE"; body?: unknown }): Promise<ActionResult<T>> {
  if (!state.book) return { ok: false, error: tr("vNotReady") };
  const r = personalRequest({ path: req.path, method: req.method, body: (req.body ?? undefined) as Body | undefined });
  return r.ok ? { ok: true, data: r.data as T } : { ok: false, error: r.error };
}

function bookRequest(req: { path: string; method: "POST" | "PATCH" | "DELETE"; body?: Body }): Result {
  const { user, book } = need();
  if (!state.books) return { ok: false, error: tr("vNotFound") };
  const r = applyBookRequest(state.books, req);
  if (!r.ok) return { ok: false, error: tr(r.error) };
  let body = r.body;
  let data: unknown = { book: r.list.books.find((b) => b._id === r.id) ?? null };
  if (req.method === "POST") {
    // the new book's copy, with its starter wallets and categories, so it works offline straight away
    const made = newBookData(user, r.id, r.title, book.person);
    body = { ...body, starter: made.starter };
    memory.set(bookKey(user, r.id), { book: made.book, entries: new Map() });
    void putBook(made.book);
    data = { book: { _id: r.id, name: r.title, isMain: false } };
  }
  if (req.method === "DELETE") void save([{ store: STORES.books, del: [bookKey(user, r.id)] }, { store: STORES.entries, clearPrefix: `${bookKey(user, r.id)}|` }]);
  // book changes go out with the main book named (the API checks the books are this person's)
  const main = r.list.books.find((b) => b.isMain)?._id ?? user;
  const op: Op = { seq: nextSeq(), user, bookId: main, kind: "req", entryId: "", body, req: { path: req.path, method: req.method }, title: r.title, at: new Date().toISOString() };
  set({ books: r.list, ops: [...state.ops, op], ...(state.book && req.method === "PATCH" && state.bookId === r.id ? { book: { ...state.book, name: r.title } } : {}) });
  void putBooks(user, r.list);
  void putOps([op]);
  if (req.method === "DELETE" && state.bookId === r.id) void switchBook(main);
  scheduleSync();
  return { ok: true, data };
}

/** Take a refused change off the "not saved" list. */
export function dismissOp(seq: number) {
  // a bill that couldn't be uploaded: the copy kept on this device goes too
  const op = state.ops.find((o) => o.seq === seq);
  if (op?.req?.path === "/me/personal/bills" && typeof op.body?.localBill === "string") void dropBill(op.user, op.body.localBill);
  set({ ops: state.ops.filter((o) => o.seq !== seq) });
  void putOps([], [seq]);
}

/* ------------------------------------------------------------------ sync */

function request(op: Op): { path: string; method: "POST" | "PATCH" | "DELETE"; body?: unknown } {
  if (op.kind === "req" && op.req) return { path: op.req.path, method: op.req.method, body: op.body ?? undefined };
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

/* ------------------------------------------------------------------ bills attached offline */

/** Upload a bill kept on this device. "retry": no internet / the server is busy. */
async function uploadBill(user: string, id: string): Promise<"retry" | { ok: true; bill: PBill } | { ok: false; error: string }> {
  const fd = await billForm(user, id);
  if (!fd) return { ok: false, error: tr("vNotFound") };
  let res: Awaited<ReturnType<typeof scanPersonalBill>>;
  try {
    res = await scanPersonalBill(fd);
  } catch {
    return "retry";
  }
  if (res.ok) return { ok: true, bill: res.data.bill };
  if (RETRY.has(res.code ?? "ERROR") && res.code !== "BILL_LIMIT" && res.code !== "BILL_TOO_BIG") return "retry";
  return { ok: false, error: res.error };
}

/** The bill is up: every waiting change and entry that used the kept one now uses it. */
function swapBill(user: string, localId: string, bill: PBill) {
  const ops = state.ops.map((o) => (o.body?.billId === localId ? { ...o, body: { ...o.body, billId: bill._id } } : o));
  set({ ops });
  void putOps(ops.filter((o) => o.body?.billId === bill._id));
  const changed = [...entryMap.values()].filter((e) => e.bill?._id === localId).map((e) => ({ ...e, bill }));
  if (changed.length && state.user === user && state.bookId) {
    const next = new Map(entryMap);
    for (const e of changed) next.set(e._id, e);
    setEntries(next);
    void putEntries(user, state.bookId, changed);
  }
  void dropBill(user, localId);
}

/** The bill was refused (monthly limit, too big …): the entry goes without it; the bill is listed as not saved. */
function refuseBill(op: Op, localId: string, error: string) {
  const ops = state.ops.map((o) => (o.body?.billId === localId ? { ...o, body: { ...o.body, billId: undefined } } : o));
  const e = entryMap.get(op.entryId);
  const note: Op = { seq: nextSeq(), user: op.user, bookId: op.bookId, kind: "req", entryId: "", body: { localBill: localId }, req: { path: "/me/personal/bills", method: "POST" }, title: e?.bill?.name ?? "", error, at: new Date().toISOString() };
  set({ ops: [...ops, note] });
  void putOps([...ops.filter((o) => o.entryId === op.entryId), note]);
  if (e?.bill?._id === localId && state.user === op.user && state.bookId === op.bookId) {
    const next = new Map(entryMap).set(e._id, { ...e, bill: null });
    setEntries(next);
    void putEntries(op.user, op.bookId, [next.get(e._id)!]);
  }
  // an edit keeps the bill the entry had on the server: the next sync shows it again
  if (op.kind === "update") needFullSync(op.bookId);
}

/** Send the waiting changes, oldest first. "stopped": no internet / the server is busy — try later. */
async function push(): Promise<{ result: "done" | "stopped"; sent: number }> {
  let sent = 0;
  for (;;) {
    const op = state.ops.find((o) => !o.error && o.user === state.user);
    if (!op) return { result: "done", sent };
    // a bill attached offline goes up first, then the entry with the real bill
    const billId = op.kind !== "req" ? op.body?.billId : undefined;
    if (isLocalBill(billId as string | undefined)) {
      const up = await uploadBill(op.user, billId as string);
      if (up === "retry") return { result: "stopped", sent };
      if (up.ok) swapBill(op.user, billId as string, up.bill);
      else refuseBill(op, billId as string, up.error);
      continue;
    }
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
    if (res.code === "NOT_FOUND" && op.kind === "req") {
      // what it changes was deleted elsewhere: the deletion wins (the next sync shows the server's copy)
      sent++;
      removeOps([op.seq]);
      if (op.entryId) dropEntry(op);
      if (op.req?.method === "DELETE") continue;
      needFullSync(op.bookId);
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
    if (op.kind === "create" || (op.kind === "req" && op.entryId)) dropEntry(op);
    if (op.kind !== "create") needFullSync(op.bookId);
  }
}

/** The Mandal hisab is asked for with the first pull, then at most every 15 minutes (it is heavier). */
const MANDALS_EVERY = 15 * 60_000;
let lastMandals = 0;
function wantMandals(): boolean {
  if (state.book && !state.book.isMain) return false;
  if (state.book?.mandals && Date.now() - lastMandals < MANDALS_EVERY) return false;
  lastMandals = Date.now();
  return true;
}

async function pull(bookId: string | null, since: string | null, ids = false, mandals = false): Promise<SyncPayload | null> {
  const q = new URLSearchParams();
  if (since) q.set("since", since);
  if (ids) q.set("ids", "1");
  if (mandals) q.set("mandals", "1");
  const qs = q.toString();
  let res: ActionResult<SyncPayload>;
  try {
    res = await personalApi<SyncPayload>({ bookId, path: `/me/personal/sync${qs ? `?${qs}` : ""}`, method: "GET" });
  } catch {
    if (mandals) lastMandals = 0;
    return null;
  }
  if (!res.ok) {
    if (mandals) lastMandals = 0;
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
  const pending = new Set(waiting.map((o) => o.entryId).filter(Boolean));
  const unsentCreates = new Set(waiting.filter((o) => o.kind === "create" || (o.kind === "req" && o.entryId)).map((o) => o.entryId));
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
  // the server's copy, with the changes still waiting to go made on top of it again
  let book = bookFromPayload({ ...final, mandals: p.mandals ?? final.mandals }, state.book);
  if (book.isMain && !book.mandals) lastMandals = 0; // ask again with the next pull
  const today = todayISO();
  for (const o of state.ops) {
    if (o.error || o.kind !== "req" || !o.req || o.user !== p.user || o.bookId !== p.book.id || o.req.path.startsWith("/me/personal/books")) continue;
    const r = applyRequest({ book, entries: [...map.values()] }, { path: o.req.path, method: o.req.method, body: o.body ?? undefined }, today);
    if (r.ok) {
      book = r.book;
      // entries a waiting change takes away (udhar removed) stay away until it is sent
      for (const id of r.dropEntryIds ?? []) map.delete(id);
    }
  }
  let books: BookList = final.books ?? p.books;
  for (const o of state.ops) {
    if (o.error || o.kind !== "req" || !o.req || o.user !== p.user || !o.req.path.startsWith("/me/personal/books")) continue;
    const r = applyBookRequest(books, { path: o.req.path, method: o.req.method, body: o.body ?? undefined });
    if (r.ok) books = r.list;
  }
  books = { ...books, activeId: p.book.id };
  // a book this person isn't in any more (removed from a family book, deleted elsewhere): its copy goes.
  // Changes still waiting for it are sent, refused, and shown as not saved.
  const gone = state.user === p.user ? (state.books?.books ?? []).filter((b) => !books.books.some((x) => x._id === b._id)) : [];
  for (const b of gone) {
    memory.delete(bookKey(p.user, b._id));
    void save([{ store: STORES.books, del: [bookKey(p.user, b._id)] }, { store: STORES.entries, clearPrefix: `${bookKey(p.user, b._id)}|` }]);
  }
  const before = entryMap;
  setEntries(map);
  set({ book, books, ready: true, failed: null });
  void putBook(book);
  void putBooks(p.user, books);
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
  if (cookieStale) await rememberOnServer();
  // the book this device is on (its own choice, also when picked offline); none yet → the server's
  let p = await pull(state.bookId, state.book?.serverTime ?? null, false, wantMandals());
  if (!p) return;
  if (p.user !== state.user || p.book.id !== state.bookId) {
    // another person signed in, or another book was picked: switch to that copy
    remember();
    writePointer({ user: p.user, bookId: p.book.id });
    await load(p.user, p.book.id);
    if (!p.full) {
      p = await pull(p.book.id, state.book?.serverTime ?? null);
      if (!p) return;
    }
  } else writePointer({ user: p.user, bookId: p.book.id });
  const moved = cookieBook !== p.book.id;
  await apply(p);
  if (moved) await rememberOnServer();
  // a hisab made on this device without an account: it's this person's now
  if (await claimGuest(p.user)) again = true;
  if (sameUser !== p.user) void forgetUsersExcept(p.user);
  void keepOtherBooks();
}

/**
 * The person's other books are kept on this device too, so switching books works offline.
 * A book with no copy here (or one older than 6 hours) is fetched whole; at most every 30 minutes.
 */
let lastKeep = 0;
async function keepOtherBooks() {
  const user = state.user;
  const list = state.books;
  if (!user || !list || Date.now() - lastKeep < 30 * 60_000) return;
  lastKeep = Date.now();
  for (const b of list.books) {
    if (b._id === state.bookId || state.user !== user) continue;
    // changes waiting for it: leave its copy as it is until they've gone
    if (state.ops.some((o) => !o.error && o.bookId === b._id)) continue;
    const kept = (await getAll<{ data: BookData }>(STORES.books, bookKey(user, b._id)).catch(() => [])).find((x) => x.data?.bookId === b._id)?.data;
    if (kept?.serverTime && Date.now() - new Date(kept.serverTime).getTime() < 6 * 3_600_000) continue;
    const p = await pull(b._id, null);
    if (!p || p.user !== user || p.book.id !== b._id) continue;
    await save([
      { store: STORES.books, put: [{ k: bookKey(user, b._id), data: bookFromPayload(p) }] },
      { store: STORES.entries, clearPrefix: `${bookKey(user, b._id)}|`, put: p.entries.map((e) => ({ k: entryKey(user, b._id, e._id), e })) },
    ]);
  }
}

let syncing: Promise<void> | null = null;
let again = false;
/** Send what's waiting, then pull. Calls while one runs are folded into one more run. */
export function syncPersonal(): Promise<void> {
  // without an account nothing leaves this device
  if (typeof window === "undefined" || started === "guest" || isGuest()) return Promise.resolve();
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
