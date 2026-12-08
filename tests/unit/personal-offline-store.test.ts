import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RawEntry, SyncPayload } from "@/features/personal/offline/model";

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
};
const W = [{ _id: "cash", name: "Cash", key: "cash", kind: "cash", isArchived: false, openingBalancePaise: 0, balancePaise: 0, entryCount: 0 }];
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
  const bookId = input.bookId ?? server.cookieBook;
  const book = (server.books[bookId] ??= new Map());
  const now = ++server.clock;
  const url = new URL(`http://x${input.path}`);
  if (url.pathname === "/me/personal/sync") {
    const since = url.searchParams.get("since");
    const sinceN = since ? new Date(since).getTime() : null;
    const all = [...book.values()];
    const payload: SyncPayload = {
      serverTime: new Date(now).toISOString(),
      full: !since,
      user: "u1",
      book: { id: bookId, name: bookId === "u1" ? "Personal" : "Office", isMain: bookId === "u1" },
      person: "Saver",
      wallets: W as unknown as SyncPayload["wallets"],
      categories: C as unknown as SyncPayload["categories"],
      settings: { monthlyBudgetPaise: null, budgetAlerts: true },
      reminders: { reminders: [], alerts: [] },
      mandalSync: null,
      mandalNames: {},
      entries: all.filter((e) => sinceN === null || e.updatedAt >= sinceN).map(({ updatedAt: _, ...e }) => e),
      entryCount: all.length,
      entryHash: sha1(all.map((e) => e._id)),
      ids: url.searchParams.get("ids") ? all.map((e) => e._id) : undefined,
    };
    return ok(payload);
  }
  const id = url.pathname.split("/")[4];
  if (input.method === "POST") {
    const b = input.body as Record<string, string>;
    if (server.keys.has(`${bookId}|${b.idempotencyKey}`)) return ok({ duplicate: true });
    if (!C.some((k) => k._id === b.categoryId && k.kind === b.type)) return fail("BAD_REQUEST", "Choose a category");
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

type Store = typeof import("@/features/personal/offline/store");
let store: Store;
const settle = async () => {
  for (let i = 0; i < 5; i++) await store.syncPersonal();
};
const spend = (amount = "50", note?: string) => ({ type: "expense" as const, amount, date: "2026-12-08", walletId: "cash", toWalletId: null, categoryId: "food", note });
const writes = () => server.calls.filter((c) => c.method !== "GET");
const serverEntry = (patch: Partial<FakeEntry> & { _id: string }, book = "u1"): FakeEntry => {
  const e: FakeEntry = { type: "expense", amountPaise: 1000, date: "2026-12-01", walletId: "cash", toWalletId: null, categoryId: "food", note: null, bill: null, source: null, createdAt: new Date(server.clock).toISOString(), updatedAt: ++server.clock, ...patch };
  (server.books[book] ??= new Map()).set(e._id, e);
  return e;
};

beforeEach(async () => {
  Object.assign(server, { offline: false, cookieBook: "u1", clock: 1_000, calls: [], keys: new Set(), books: {} });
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
    expect(s.book?.wallets.map((w) => w._id)).toEqual(["cash"]);
    expect(JSON.parse(window.localStorage.getItem("mh-ph-active")!)).toEqual({ user: "u1", bookId: "u1" });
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
    C[0].kind = "income";
    server.offline = false;
    await settle();
    C[0].kind = "expense";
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

  it("signing out forgets the copy", async () => {
    serverEntry({ _id: "s1" });
    await settle();
    await store.forgetSignedOut();
    expect(store.getPersonalState()).toMatchObject({ ready: false, user: null, entries: [] });
    expect(window.localStorage.getItem("mh-ph-active")).toBeNull();
  });
});
