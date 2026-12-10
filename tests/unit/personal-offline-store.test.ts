import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RawEntry, SyncPayload } from "@/features/personal/offline/model";
import { STARTER_CATEGORIES, STARTER_WALLETS, type RawReminder } from "@/features/personal/offline/local";

/**
 * Personal Hisab offline: changes are made on the device and sent later, in order, to the book
 * they were made in; the copy follows edits and deletions made elsewhere. A fake server stands in
 * for the API (same rules as mandal-hisab-backend's personal-sync.service).
 */

type Body = Record<string, string | null | undefined>;
type Call = { bookId: string | null; path: string; method: string; body?: Body };
type FakeEntry = RawEntry & { updatedAt: number };

const server = {
  offline: false,
  cookieBook: "u1",
  clock: 1_000,
  calls: [] as Call[],
  keys: new Set<string>(),
  books: {} as Record<string, Map<string, FakeEntry>>,
  meta: {} as Record<string, { wallets: typeof W; categories: typeof C; reminders: RawReminder[] }>,
  bookList: [{ _id: "u1", name: "Personal", isMain: true }] as { _id: string; name: string; isMain: boolean }[],
  onSync: null as null | (() => void),
};
const CASH = "c".repeat(24);
const W = [{ _id: CASH, name: "Cash", key: "cash", kind: "cash", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 }];
const C = [
  { _id: "food", kind: "expense", name: "Food", key: "food", tone: "orange", icon: null, monthlyBudgetPaise: null, isArchived: false },
  { _id: "salary", kind: "income", name: "Salary", key: "salary", tone: "emerald", icon: null, monthlyBudgetPaise: null, isArchived: false },
];
const sha1 = (ids: string[]) => createHash("sha1").update([...ids].sort().join(",")).digest("hex");
const ok = (data: unknown) => ({ ok: true as const, data });
const fail = (code: string, error = code) => ({ ok: false as const, code, error });

function fakeApi(input: Call) {
  if (server.offline) throw new TypeError("Failed to fetch");
  server.calls.push(input);
  const asked = input.bookId ?? server.cookieBook;
  // an unknown book is answered as the main book (like the API's withBook)
  const bookId = server.bookList.some((b) => b._id === asked) ? asked : "u1";
  const book = (server.books[bookId] ??= new Map());
  const meta = (server.meta[bookId] ??= { wallets: structuredClone(W), categories: structuredClone(C), reminders: [] });
  const now = ++server.clock;
  const url = new URL(`http://x${input.path}`);
  if (url.pathname === "/me/personal/sync") {
    server.onSync?.();
    const since = url.searchParams.get("since");
    const sinceN = since ? new Date(since).getTime() : null;
    const all = [...book.values()];
    const payload: SyncPayload = {
      serverTime: new Date(now).toISOString(),
      full: !since,
      user: "u1",
      book: { id: bookId, name: bookId === "u1" ? "Personal" : "Office", isMain: bookId === "u1" },
      person: "Saver",
      wallets: structuredClone(meta.wallets) as unknown as SyncPayload["wallets"],
      categories: structuredClone(meta.categories) as unknown as SyncPayload["categories"],
      settings: { monthlyBudgetPaise: null, budgetAlerts: true },
      reminders: { reminders: [], alerts: [] },
      reminderDocs: structuredClone(meta.reminders),
      books: { activeId: bookId, max: 10, books: structuredClone(server.bookList) },
      mandalSync: null,
      mandalNames: {},
      entries: all.filter((e) => sinceN === null || e.updatedAt >= sinceN).map(({ updatedAt: _, ...e }) => e),
      entryCount: all.length,
      entryHash: sha1(all.map((e) => e._id)),
      ids: url.searchParams.get("ids") ? all.map((e) => e._id) : undefined,
      mandals: url.searchParams.get("mandals") && bookId === "u1" ? { at: new Date(now).toISOString(), items: [{ organizationId: "o".repeat(24), name: "Shree Mandal", currency: "INR", savingsPaise: 500000, upadPaise: 100000, haptaDuePaise: 50000, haptaDueMonths: 1, upadInterestDuePaise: 0, upadInstallmentDuePaise: 0, payNowPaise: 50000, nextHapta: { dueDate: "2027-01-10", amountPaise: 50000 } }] } : undefined,
    };
    return ok(payload);
  }
  const [, , , what, id, action] = url.pathname.split("/");
  const b0 = (input.body ?? {}) as Record<string, string>;
  if (what === "wallets" && input.method === "POST") {
    if (meta.wallets.some((w) => w.name.toLowerCase() === b0.name.toLowerCase())) return fail("CONFLICT", "You already have a wallet with this name");
    meta.wallets.push({ _id: b0.id, name: b0.name, key: null as unknown as string, kind: (b0.kind ?? "cash") as "cash", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 });
    return ok({ wallet: { _id: b0.id } });
  }
  if (what === "wallets" && input.method === "PATCH") {
    const w = meta.wallets.find((x) => x._id === id);
    if (!w) return fail("NOT_FOUND", "Wallet not found");
    if (b0.name) w.name = b0.name;
    return ok({ wallet: w });
  }
  if (what === "settings") return ok({});
  if (what === "books" && input.method === "POST") {
    const st = (input.body as unknown as { starter: { wallets: Record<string, string>; categories: Record<string, string> } }).starter;
    server.bookList.push({ _id: b0.id, name: b0.name, isMain: false });
    server.meta[b0.id] = {
      wallets: STARTER_WALLETS.map((w) => ({ _id: st.wallets[w.key], name: w.name, key: w.key, kind: w.kind as "cash", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 })),
      categories: STARTER_CATEGORIES.map((k) => ({ _id: st.categories[k.key], kind: k.kind as "expense", name: k.name, key: k.key, tone: k.tone as "orange", icon: null, monthlyBudgetPaise: null, isArchived: false })),
      reminders: [],
    };
    return ok({ book: { _id: b0.id } });
  }
  if (what === "reminders" && input.method === "POST" && !id) {
    meta.reminders.push({ _id: b0.id, kind: "pay", title: b0.title, note: null, person: null, phone: null, amountPaise: b0.amount ? Math.round(Number(b0.amount) * 100) : null, categoryId: b0.categoryId ?? null, walletId: b0.walletId ?? null, repeat: b0.repeat as "monthly", dueDate: b0.dueDate, time: b0.time, anchorDay: Number(b0.dueDate.slice(8, 10)), remindBeforeMinutes: Number(b0.remindBeforeMinutes), notifiedFor: null, isActive: true, lastPaidDate: null });
    return ok({ reminder: { _id: b0.id } });
  }
  if (what === "reminders" && action === "paid") {
    const r = meta.reminders.find((x) => x._id === id);
    if (!r) return fail("NOT_FOUND", "Reminder not found");
    const amount = b0.amount ? Math.round(Number(b0.amount) * 100) : r.amountPaise!;
    book.set(b0.entryId, { _id: b0.entryId, type: "expense", amountPaise: amount, date: b0.date ?? "2026-12-08", walletId: b0.walletId ?? r.walletId!, toWalletId: null, categoryId: r.categoryId, note: r.title, bill: null, source: null, createdAt: new Date(now).toISOString(), updatedAt: now });
    r.isActive = false;
    return ok({ entry: { _id: b0.entryId } });
  }
  if (input.method === "POST") {
    const b = input.body as Record<string, string>;
    if (server.keys.has(`${bookId}|${b.idempotencyKey}`)) return ok({ duplicate: true });
    if (!meta.categories.some((k) => k._id === b.categoryId && k.kind === b.type)) return fail("BAD_REQUEST", "Choose a category");
    if (!meta.wallets.some((w) => w._id === b.walletId)) return fail("NOT_FOUND", "Wallet not found");
    server.keys.add(`${bookId}|${b.idempotencyKey}`);
    book.set(b.id, { _id: b.id, type: b.type as RawEntry["type"], amountPaise: Math.round(Number(b.amount) * 100), date: b.date, walletId: b.walletId, toWalletId: null, categoryId: b.categoryId, note: b.note ?? null, bill: null, source: null, createdAt: new Date(now).toISOString(), updatedAt: now });
    return ok({ entry: { _id: b.id } });
  }
  const cur = book.get(id);
  if (!cur) return fail("NOT_FOUND", "Entry not found");
  if (input.method === "DELETE") {
    book.delete(id);
    return ok({ ok: true });
  }
  book.set(id, { ...cur, amountPaise: Math.round(Number(input.body?.amount) * 100), note: input.body?.note ?? null, updatedAt: now });
  return ok({ entry: { _id: id } });
}

vi.mock("@/app/actions/personal", () => ({ personalApi: vi.fn(async (input: Call) => fakeApi(input)) }));
// the server remembering this device's book (a cookie): nothing to check here
const bills = { answer: null as null | { ok: false; code: string; error: string }, uploaded: [] as string[] };
vi.mock("@/app/actions/api", () => ({
  selectBook: vi.fn(async () => {}),
  // the bill upload (a server action taking FormData)
  scanPersonalBill: vi.fn(async (fd: FormData) => {
    if (server.offline) throw new TypeError("Failed to fetch");
    if (bills.answer) return bills.answer;
    const f = fd.get("file") as File;
    bills.uploaded.push(f.name);
    return { ok: true, data: { bill: { _id: "b".repeat(24), name: f.name, contentType: f.type, size: f.size }, reading: null, readError: null, usage: { used: 1, limit: 10, left: 9, reads: false } } };
  }),
}));

type Store = typeof import("@/features/personal/offline/store");
let store: Store;
const settle = async () => {
  for (let i = 0; i < 5; i++) await store.syncPersonal();
};
const spend = (amount = "50", note?: string) => ({ type: "expense" as const, amount, date: "2026-12-08", walletId: CASH, toWalletId: null, categoryId: "food", note });
const writes = () => server.calls.filter((c) => c.method !== "GET");
const serverEntry = (patch: Partial<FakeEntry> & { _id: string }, book = "u1"): FakeEntry => {
  const e: FakeEntry = { type: "expense", amountPaise: 1000, date: "2026-12-01", walletId: CASH, toWalletId: null, categoryId: "food", note: null, bill: null, source: null, createdAt: new Date(server.clock).toISOString(), updatedAt: ++server.clock, ...patch };
  (server.books[book] ??= new Map()).set(e._id, e);
  return e;
};

beforeEach(async () => {
  Object.assign(bills, { answer: null, uploaded: [] });
  Object.assign(server, { offline: false, cookieBook: "u1", clock: 1_000, calls: [], keys: new Set(), books: {}, meta: {}, bookList: [{ _id: "u1", name: "Personal", isMain: true }], onSync: null });
  window.localStorage.clear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.resetModules();
  store = await import("@/features/personal/offline/store");
  store.startPersonalOffline();
  await settle();
});
afterEach(() => vi.restoreAllMocks());

describe("Personal Hisab offline store", () => {
  it("loads the book from the server on first open", () => {
    const s = store.getPersonalState();
    expect(s).toMatchObject({ ready: true, user: "u1", bookId: "u1" });
    expect(s.book?.wallets.map((w) => w._id)).toEqual([CASH]);
    expect(JSON.parse(window.localStorage.getItem("mh-ph-active")!)).toEqual({ user: "u1", bookId: "u1" });
  });

  it("keeps the person's Mandal hisab, asked for at most every 15 minutes", async () => {
    const asked = () => server.calls.filter((c) => c.path.includes("mandals=1")).length;
    expect(asked()).toBe(1);
    expect(store.getPersonalState().book?.mandals?.items[0]).toMatchObject({ name: "Shree Mandal", savingsPaise: 500000 });
    await settle();
    expect(asked()).toBe(1);
    // the last copy stays when a pull comes without it
    expect(store.getPersonalState().book?.mandals?.items).toHaveLength(1);
    const later = Date.now() + 16 * 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    await store.syncPersonal();
    expect(asked()).toBe(2);
  });

  it("an entry made offline shows at once, waits, and is sent once with its own id when back online", async () => {
    server.offline = true;
    const id = store.addEntry(spend("75.50", "Tea"), "pe-1");
    expect(store.getPersonalState().entries.find((e) => e._id === id)).toMatchObject({ amountPaise: 7550, note: "Tea" });
    expect(store.getPersonalState().ops).toHaveLength(1);
    await settle();
    expect(store.getPersonalState().ops).toHaveLength(1);

    server.offline = false;
    await settle();
    expect(writes()).toEqual([{ bookId: "u1", path: "/me/personal/entries", method: "POST", body: expect.objectContaining({ id, idempotencyKey: "pe-1", amount: "75.50" }) }]);
    expect(store.getPersonalState().ops).toEqual([]);
    expect(server.books.u1.get(id)?.amountPaise).toBe(7550);
    expect(store.getPersonalState().entries.map((e) => e._id)).toEqual([id]);
  });

  it("a sync that stops at once because the device is offline doesn't block the next one", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    store.addEntry(spend("5"), "pe-off");
    await store.syncPersonal();
    expect(store.getPersonalState().syncing).toBe(false);
    online.mockReturnValue(true);
    await store.syncPersonal();
    expect(writes()).toHaveLength(1);
    expect(store.getPersonalState().ops).toEqual([]);
  });

  it("edits and deletes before sending fold into what is finally sent", async () => {
    server.offline = true;
    const a = store.addEntry(spend("10"), "pe-a");
    store.editEntry(a, spend("12", "changed"));
    const b = store.addEntry(spend("20"), "pe-b");
    store.deleteEntry(b);
    expect(store.getPersonalState().ops.map((o) => o.kind)).toEqual(["create"]);
    server.offline = false;
    await settle();
    expect(writes().map((c) => [c.method, c.body?.amount, c.body?.note])).toEqual([["POST", "12", "changed"]]);
    expect(store.getPersonalState().entries.map((e) => e._id)).toEqual([a]);
  });

  it("changes to an entry already on the server go as edits and deletes, in order", async () => {
    serverEntry({ _id: "s1" });
    serverEntry({ _id: "s2" });
    await settle();
    server.offline = true;
    store.editEntry("s1", spend("99"));
    store.editEntry("s1", spend("98"));
    store.deleteEntry("s2");
    expect(store.getPersonalState().ops.map((o) => o.kind)).toEqual(["update", "delete"]);
    server.offline = false;
    await settle();
    expect(writes().map((c) => [c.method, c.path, c.body?.amount])).toEqual([
      ["PATCH", "/me/personal/entries/s1", "98"],
      ["DELETE", "/me/personal/entries/s2", undefined],
    ]);
    expect(server.books.u1.get("s1")?.amountPaise).toBe(9800);
    expect(store.getPersonalState().entries.map((e) => e._id)).toEqual(["s1"]);
  });

  it("follows edits and deletions made on another device", async () => {
    serverEntry({ _id: "s1", note: "old" });
    serverEntry({ _id: "s2" });
    await settle();
    server.books.u1.set("s1", { ...server.books.u1.get("s1")!, note: "new", updatedAt: ++server.clock });
    server.books.u1.delete("s2");
    serverEntry({ _id: "s3" });
    await settle();
    const s = store.getPersonalState();
    expect(s.entries.map((e) => e._id).sort()).toEqual(["s1", "s3"]);
    expect(s.entries.find((e) => e._id === "s1")?.note).toBe("new");
  });

  it("a change the server refuses is listed as not saved, and the copy goes back to the server's", async () => {
    server.offline = true;
    const bad = store.addEntry({ ...spend("5"), categoryId: "food" }, "pe-bad");
    // the category stopped being valid before it reached the server
    server.meta.u1.categories[0].kind = "income";
    server.offline = false;
    await settle();
    server.meta.u1.categories[0].kind = "expense";
    const s = store.getPersonalState();
    expect(s.ops).toEqual([expect.objectContaining({ kind: "create", entryId: bad, error: "Choose a category" })]);
    expect(s.entries.find((e) => e._id === bad)).toBeUndefined();
    store.dismissOp(s.ops[0].seq);
    expect(store.getPersonalState().ops).toEqual([]);
  });

  it("an edit to an entry deleted elsewhere: the deletion wins", async () => {
    serverEntry({ _id: "s1" });
    await settle();
    server.offline = true;
    store.editEntry("s1", spend("40"));
    server.books.u1.delete("s1");
    server.offline = false;
    await settle();
    expect(store.getPersonalState().ops).toEqual([]);
    expect(store.getPersonalState().entries).toEqual([]);
  });

  it("a change made in one book is sent to that book even after switching to another", async () => {
    server.offline = true;
    const id = store.addEntry(spend("30"), "pe-book");
    server.offline = false;
    server.bookList.push({ _id: "b2", name: "Office", isMain: false });
    server.cookieBook = "b2";
    // the switch happens before the queued change goes out
    const switching = store.switchBook("b2");
    await switching;
    await settle();
    expect(writes()).toEqual([expect.objectContaining({ bookId: "u1", method: "POST", body: expect.objectContaining({ id }) })]);
    expect(server.books.u1.has(id)).toBe(true);
    expect(server.books.b2?.has(id) ?? false).toBe(false);
    expect(store.getPersonalState()).toMatchObject({ bookId: "b2", entries: [] });
  });

  it("a wallet made offline can be used straight away; both go to the server in order", async () => {
    server.offline = true;
    const w = store.personalRequest({ path: "/me/personal/wallets", method: "POST", body: { name: "Paytm", kind: "upi" } });
    expect(w.ok).toBe(true);
    const wid = store.getPersonalState().book!.wallets.at(-1)!._id;
    store.addEntry({ ...spend("15"), walletId: wid }, "pe-w");
    expect(store.personalRequest({ path: "/me/personal/wallets", method: "POST", body: { name: "paytm" } })).toMatchObject({ ok: false });
    server.offline = false;
    await settle();
    expect(writes().map((c) => [c.method, c.path, c.body?.id === wid || c.body?.walletId === wid])).toEqual([
      ["POST", "/me/personal/wallets", true],
      ["POST", "/me/personal/entries", true],
    ]);
    expect(server.meta.u1.wallets.map((x) => x._id)).toContain(wid);
    expect(store.getPersonalState().book!.wallets.find((x) => x._id === wid)?.name).toBe("Paytm");
  });

  it("a book made offline: switch to it, add an entry with its starter wallet; it all goes to the server in order", async () => {
    server.offline = true;
    const made = store.personalRequest({ path: "/me/personal/books", method: "POST", body: { name: "Shop" } });
    expect(made.ok).toBe(true);
    const id = (made as { data: { book: { _id: string } } }).data.book._id;
    await store.switchBook(id);
    const s = store.getPersonalState();
    expect(s).toMatchObject({ bookId: id, ready: true });
    expect(s.books?.books.map((b) => b.name)).toEqual(["Personal", "Shop"]);
    const cash = s.book!.wallets.find((w) => w.key === "cash")!._id;
    const food = s.book!.categories.find((k) => k.key === "food")!._id;
    store.addEntry({ ...spend("40"), walletId: cash, categoryId: food }, "pe-shop");
    server.offline = false;
    await settle();
    expect(writes().map((c) => [c.method, c.path, c.bookId])).toEqual([
      ["POST", "/me/personal/books", "u1"],
      ["POST", "/me/personal/entries", id],
    ]);
    expect(server.books[id]?.size).toBe(1);
    expect(store.getPersonalState()).toMatchObject({ bookId: id, ops: [] });
    expect(store.getPersonalState().entries).toHaveLength(1);
  });

  it("a reminder marked paid offline: its entry shows at once and keeps its id on the server", async () => {
    server.offline = true;
    const made = store.personalRequest({ path: "/me/personal/reminders", method: "POST", body: { kind: "pay", title: "Rent", amount: "5000", categoryId: "food", walletId: CASH, repeat: "once", dueDate: "2026-12-08", time: "10:00", remindBeforeMinutes: 60 } });
    expect(made.ok).toBe(true);
    const rid = store.getPersonalState().book!.reminderDocs[0]._id;
    const paid = store.personalRequest({ path: `/me/personal/reminders/${rid}/paid`, method: "POST", body: { record: true, amount: "5000", date: "2026-12-08", walletId: CASH } });
    expect(paid.ok).toBe(true);
    const entry = store.getPersonalState().entries.find((e) => e.note === "Rent")!;
    expect(entry.amountPaise).toBe(500000);
    expect(store.getPersonalState().book!.reminderDocs[0].isActive).toBe(false);
    server.offline = false;
    await settle();
    expect(writes().map((c) => c.path)).toEqual(["/me/personal/reminders", `/me/personal/reminders/${rid}/paid`]);
    expect(writes()[1].body?.entryId).toBe(entry._id);
    expect(store.getPersonalState().entries.map((e) => e._id)).toEqual([entry._id]);
    expect(store.getPersonalState().ops).toEqual([]);
  });

  it("a change made while a sync is on its way stays on top of what the server sent", async () => {
    server.onSync = () => {
      server.onSync = null;
      server.offline = true;
    };
    // the sync below finds the network gone after it started; the rename waits, but shows
    const sync = store.syncPersonal();
    store.personalRequest({ path: `/me/personal/wallets/${CASH}`, method: "PATCH", body: { name: "Pocket" } });
    await sync;
    expect(store.getPersonalState().book!.wallets[0].name).toBe("Pocket");
    server.offline = false;
    await settle();
    expect(server.meta.u1.wallets[0].name).toBe("Pocket");
    expect(store.getPersonalState().book!.wallets[0].name).toBe("Pocket");
  });

  it("a bill attached offline is uploaded first, then the entry goes with the real bill", async () => {
    const { keepBill } = await import("@/features/personal/offline/bills");
    server.offline = true;
    const bill = await keepBill("u1", new File(["photo"], "bill.jpg", { type: "image/jpeg" }));
    expect(bill._id).toMatch(/^local-/);
    const id = store.addEntry({ ...spend("60"), bill }, "pe-bill");
    expect(store.getPersonalState().entries[0].bill?._id).toBe(bill._id);
    server.offline = false;
    await settle();
    expect(bills.uploaded).toEqual(["bill.jpg"]);
    expect(writes()[0].body).toMatchObject({ id, billId: "b".repeat(24) });
    expect(store.getPersonalState().ops).toEqual([]);
  });

  it("a bill the server refuses: the entry is saved without it, and the bill is listed as not saved", async () => {
    const { keepBill } = await import("@/features/personal/offline/bills");
    server.offline = true;
    const bill = await keepBill("u1", new File(["photo"], "eleventh.jpg", { type: "image/jpeg" }));
    store.addEntry({ ...spend("70"), bill }, "pe-bill2");
    bills.answer = { ok: false, code: "BILL_LIMIT", error: "You've used all 10 bills this month" };
    server.offline = false;
    await settle();
    expect(writes()).toHaveLength(1);
    expect(writes()[0].body?.billId).toBeUndefined();
    const ops = store.getPersonalState().ops;
    expect(ops).toEqual([expect.objectContaining({ req: { path: "/me/personal/bills", method: "POST" }, title: "eleventh.jpg", error: "You've used all 10 bills this month" })]);
    store.dismissOp(ops[0].seq);
    expect(store.getPersonalState().ops).toEqual([]);
  });

  it("signing out forgets the copy", async () => {
    serverEntry({ _id: "s1" });
    await settle();
    await store.forgetSignedOut();
    expect(store.getPersonalState()).toMatchObject({ ready: false, user: null, entries: [] });
    expect(window.localStorage.getItem("mh-ph-active")).toBeNull();
  });
});

describe("Personal Hisab without an account", () => {
  /** "Start without an account" on a fresh device */
  const asGuest = async () => {
    vi.resetModules();
    window.localStorage.clear();
    store = await import("@/features/personal/offline/store");
    store.startPersonalOffline({ guest: true });
    for (let i = 0; i < 50 && !store.getPersonalState().ready; i++) await new Promise((r) => setTimeout(r, 0));
    server.calls = [];
  };
  /** spending in the device's own starter wallet and category */
  const guestSpend = (amount: string) => {
    const b = store.getPersonalState().book!;
    return { type: "expense" as const, amount, date: "2026-12-09", walletId: b.wallets.find((w) => w.key === "cash")!._id, toWalletId: null, categoryId: b.categories.find((k) => k.key === "food")!._id, note: "Vegetables" };
  };
  /** the sign-in page, then Personal Hisab signed in */
  const signIn = async () => {
    await store.forgetSignedOut();
    store.startPersonalOffline();
    await settle();
    await settle();
  };

  it("keeps everything on the device and sends nothing", async () => {
    await asGuest();
    expect(store.getPersonalState()).toMatchObject({ user: "guest", ready: true });
    expect(store.isGuest()).toBe(true);
    expect(store.getPersonalState().books).toMatchObject({ max: 1, books: [{ isMain: true }] });
    store.addEntry(guestSpend("240"), "g-1");
    await store.syncPersonal();
    expect(store.getPersonalState().entries).toHaveLength(1);
    expect(store.getPersonalState().ops).toHaveLength(1);
    expect(server.calls).toEqual([]);
  });

  it("a new account: what was noted moves into the main book, with the account's own wallet and category", async () => {
    await asGuest();
    store.addEntry(guestSpend("240"), "g-1");
    const claimed = vi.fn();
    store.onGuestClaimed(claimed);
    await signIn();
    expect(writes().map((c) => [c.method, c.path, c.bookId])).toEqual([["POST", "/me/personal/entries", "u1"]]);
    expect(writes()[0].body).toMatchObject({ walletId: CASH, categoryId: "food", amount: "240" });
    expect(server.books.u1?.size).toBe(1);
    expect(claimed).toHaveBeenCalledWith({ book: null });
    expect(store.getPersonalState()).toMatchObject({ user: "u1", bookId: "u1", ops: [] });
  });

  it("an account that already has entries: the phone's hisab becomes a book of its own, nothing else changes", async () => {
    serverEntry({ _id: "s1" });
    await asGuest();
    store.addEntry(guestSpend("240"), "g-1");
    const claimed = vi.fn();
    store.onGuestClaimed(claimed);
    await signIn();
    const w = writes();
    expect(w.map((c) => [c.method, c.path])).toEqual([
      ["POST", "/me/personal/books"],
      ["POST", "/me/personal/entries"],
    ]);
    const id = (w[0].body as unknown as { id: string }).id;
    expect(w[1].bookId).toBe(id);
    expect(server.books[id]?.size).toBe(1);
    expect(server.books.u1?.size).toBe(1);
    expect(claimed).toHaveBeenCalledWith({ book: "guestBook" });
    expect(store.getPersonalState().ops).toEqual([]);
  });
});
