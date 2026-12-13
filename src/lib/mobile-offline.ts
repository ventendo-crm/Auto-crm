export const MOBILE_QUEUE_EVENT = "importcrm-mobile-queue";

const DB_NAME = "importcrm-mobile";
const DB_VERSION = 1;
const CACHE_STORE = "cache";
const QUEUE_STORE = "queue";

export interface MobileQueueFile {
  field: string;
  name: string;
  type: string;
  blob: Blob;
}

export interface MobileQueueItem {
  id: string;
  createdAt: string;
  label: string;
  path: string;
  method: "POST" | "PATCH";
  json?: Record<string, unknown> | null;
  formFields?: Record<string, string> | null;
  file?: MobileQueueFile | null;
  error?: string;
}

interface CacheRecord<T> {
  key: string;
  savedAt: string;
  data: T;
}

type QueueDraft = Omit<MobileQueueItem, "id" | "createdAt" | "error">;

let dbPromise: Promise<IDBDatabase> | null = null;
let flushing = false;

export function isPhoneLayout(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(max-width: 767px)").matches ||
    navigator.userAgent.includes("ImportCrmAndroid")
  );
}

export function staffHomePath(): string {
  return isPhoneLayout() ? "/today" : "/dashboard";
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function emitQueueChange() {
  window.dispatchEvent(new Event(MOBILE_QUEUE_EVENT));
}

export async function readCache<T>(key: string): Promise<CacheRecord<T> | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CACHE_STORE, "readonly");
    const request = tx.objectStore(CACHE_STORE).get(key);
    request.onsuccess = () => resolve((request.result as CacheRecord<T> | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

export async function writeCache<T>(key: string, data: T): Promise<string> {
  const savedAt = new Date().toISOString();
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(CACHE_STORE, "readwrite");
    tx.objectStore(CACHE_STORE).put({ key, savedAt, data });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return savedAt;
}

export async function loadWithPhoneCache<T>(
  key: string,
  load: () => Promise<T>,
): Promise<{ data: T; savedAt: string; fromCache: boolean }> {
  if (isPhoneLayout() && typeof navigator !== "undefined" && !navigator.onLine) {
    const cached = await readCache<T>(key);
    if (cached) return { data: cached.data, savedAt: cached.savedAt, fromCache: true };
    throw new Error("Нет сохранённой копии. Откройте экран при наличии сети.");
  }

  try {
    const data = await load();
    if (isPhoneLayout()) {
      const savedAt = await writeCache(key, data);
      return { data, savedAt, fromCache: false };
    }
    return { data, savedAt: new Date().toISOString(), fromCache: false };
  } catch (err) {
    if (isPhoneLayout()) {
      const cached = await readCache<T>(key);
      if (cached) return { data: cached.data, savedAt: cached.savedAt, fromCache: true };
    }
    throw err;
  }
}

export async function listQueue(): Promise<MobileQueueItem[]> {
  const db = await openDb();
  const items = await new Promise<MobileQueueItem[]>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readonly");
    const request = tx.objectStore(QUEUE_STORE).getAll();
    request.onsuccess = () => resolve((request.result as MobileQueueItem[]) ?? []);
    request.onerror = () => reject(request.error);
  });
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function putQueue(item: MobileQueueItem): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    tx.objectStore(QUEUE_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  emitQueueChange();
}

async function deleteQueue(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    tx.objectStore(QUEUE_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  emitQueueChange();
}

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  return false;
}

function httpError(message: string, status: number): Error {
  const error = new Error(message) as Error & { status?: number };
  error.status = status;
  return error;
}

async function deliver(item: QueueDraft | MobileQueueItem): Promise<unknown> {
  let body: BodyInit | undefined;
  const headers: Record<string, string> = {};

  if (item.file) {
    const form = new FormData();
    for (const [key, value] of Object.entries(item.formFields ?? {})) {
      form.append(key, value);
    }
    form.append(item.file.field, item.file.blob, item.file.name);
    body = form;
  } else if (item.json) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(item.json);
  }

  const response = await fetch(item.path, {
    method: item.method,
    credentials: "include",
    headers,
    body,
  });

  let payload: { success?: boolean; error?: string; data?: unknown } | null = null;
  try {
    payload = (await response.json()) as { success?: boolean; error?: string; data?: unknown };
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.success === false) {
    throw httpError(payload?.error ?? "Не удалось отправить", response.status);
  }

  return payload?.data;
}

export async function sendOrQueue(
  draft: QueueDraft,
): Promise<{ status: "sent" | "queued"; data?: unknown }> {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  if (isPhoneLayout() && offline) {
    await putQueue({
      ...draft,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    });
    return { status: "queued" };
  }

  try {
    const data = await deliver(draft);
    return { status: "sent", data };
  } catch (err) {
    if (isPhoneLayout() && isNetworkError(err)) {
      await putQueue({
        ...draft,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      });
      return { status: "queued" };
    }
    throw err;
  }
}

export async function rememberOffline(drafts: QueueDraft[]): Promise<void> {
  for (const draft of drafts) {
    await putQueue({
      ...draft,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    });
  }
}

export async function flushMobileQueue(): Promise<void> {
  if (flushing || typeof navigator === "undefined" || !navigator.onLine) return;
  flushing = true;
  try {
    const items = await listQueue();
    for (const item of items) {
      try {
        await deliver(item);
        await deleteQueue(item.id);
      } catch (err) {
        if (isNetworkError(err)) break;
        await putQueue({
          ...item,
          error: err instanceof Error ? err.message : "Не удалось отправить",
        });
        break;
      }
    }
  } finally {
    flushing = false;
  }
}
