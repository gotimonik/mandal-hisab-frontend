/**
 * A very small IndexedDB wrapper for the offline Personal Hisab: three stores, whole records,
 * nothing clever. When IndexedDB isn't available (some private modes) every call fails and the
 * caller keeps working from memory for this visit.
 */

const NAME = "mh-personal";
const VERSION = 2;
export const STORES = { books: "books", entries: "entries", ops: "ops", bills: "bills" } as const;
type StoreName = (typeof STORES)[keyof typeof STORES];

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no IndexedDB"));
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // books: `${user}|${bookId}` → BookData; entries: `${user}|${bookId}|${id}` → LocalEntry; ops: seq → Op
      if (!db.objectStoreNames.contains(STORES.books)) db.createObjectStore(STORES.books, { keyPath: "k" });
      if (!db.objectStoreNames.contains(STORES.entries)) db.createObjectStore(STORES.entries, { keyPath: "k" });
      if (!db.objectStoreNames.contains(STORES.ops)) db.createObjectStore(STORES.ops, { keyPath: "seq" });
      // v2: bill photos / PDFs attached offline, until they're uploaded: `${user}|${localId}` → { file, … }
      if (!db.objectStoreNames.contains(STORES.bills)) db.createObjectStore(STORES.bills, { keyPath: "k" });
    };
    req.onsuccess = () => {
      const db = req.result;
      // another tab upgraded the database: let go so it can
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
  opening.catch(() => {
    opening = null;
  });
  return opening;
}

const done = (t: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error("aborted"));
  });

/** Every record whose key starts with `prefix` (all of them for ""). */
export async function getAll<T>(store: StoreName, prefix = ""): Promise<T[]> {
  const db = await open();
  const t = db.transaction(store, "readonly");
  const range = prefix ? IDBKeyRange.bound(prefix, `${prefix}￿`) : undefined;
  const req = t.objectStore(store).getAll(range);
  await done(t);
  return req.result as T[];
}

export async function get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await open();
  const t = db.transaction(store, "readonly");
  const req = t.objectStore(store).get(key);
  await done(t);
  return req.result as T | undefined;
}

/** Puts and deletes across stores, all or nothing. */
export async function write(changes: { store: StoreName; put?: unknown[]; del?: IDBValidKey[]; clearPrefix?: string }[]) {
  const db = await open();
  const t = db.transaction([...new Set(changes.map((c) => c.store))], "readwrite");
  for (const c of changes) {
    const s = t.objectStore(c.store);
    if (c.clearPrefix !== undefined) s.delete(IDBKeyRange.bound(c.clearPrefix, `${c.clearPrefix}￿`));
    for (const k of c.del ?? []) s.delete(k);
    for (const v of c.put ?? []) s.put(v);
  }
  await done(t);
}
