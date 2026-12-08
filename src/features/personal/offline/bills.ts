/**
 * Bills attached without internet. The photo / PDF is kept on this device (IndexedDB) under an
 * id of its own ("local-…") and goes on the entry at once; ./store uploads it just before that
 * entry is sent, and puts the real bill on the entry. If the upload is refused (the monthly limit,
 * too big …), the entry is saved without it and the bill shows in the "not saved" list.
 */
import type { PBill } from "../types";
import { get, write, STORES } from "./idb";
import { newObjectId } from "./model";

interface KeptBill {
  k: string;
  user: string;
  id: string;
  file: Blob;
  name: string;
  type: string;
  size: number;
  at: string;
}

export const isLocalBill = (id: string | null | undefined): id is string => typeof id === "string" && id.startsWith("local-");

const key = (user: string, id: string) => `${user}|${id}`;
/** for devices that can't keep anything (private modes): this visit only */
const memory = new Map<string, KeptBill>();

/** Keep a (prepared) bill on this device; the entry gets this bill at once. */
export async function keepBill(user: string, file: File): Promise<PBill> {
  const id = `local-${newObjectId()}`;
  const kept: KeptBill = { k: key(user, id), user, id, file, name: file.name || "bill", type: file.type || "application/octet-stream", size: file.size, at: new Date().toISOString() };
  memory.set(kept.k, kept);
  await write([{ store: STORES.bills, put: [kept] }]).catch(() => {});
  return { _id: id, name: kept.name, contentType: kept.type, size: kept.size };
}

export async function keptBill(user: string, id: string): Promise<KeptBill | null> {
  return memory.get(key(user, id)) ?? (await get<KeptBill>(STORES.bills, key(user, id)).catch(() => undefined)) ?? null;
}

export async function dropBill(user: string, id: string) {
  memory.delete(key(user, id));
  await write([{ store: STORES.bills, del: [key(user, id)] }]).catch(() => {});
}

/** Open a bill: one kept on this device from here, an uploaded one from the server. */
export async function openBill(user: string | null, bill: PBill) {
  if (!isLocalBill(bill._id)) return void window.open(`/api/personal-bill/${bill._id}`, "_blank", "noopener,noreferrer");
  const kept = user ? await keptBill(user, bill._id) : null;
  if (!kept) return;
  const url = URL.createObjectURL(kept.file);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The kept file, ready to upload (FormData "file", as the bill scan takes it). */
export async function billForm(user: string, id: string): Promise<FormData | null> {
  const kept = await keptBill(user, id);
  if (!kept) return null;
  const fd = new FormData();
  fd.set("file", new File([kept.file], kept.name, { type: kept.type }));
  return fd;
}
