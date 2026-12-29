/**
 * Progress photo storage client (Requirements 10.3, 10.5, 10.8, 11.2).
 * Photos wait in an IndexedDB outbox until they are uploaded straight to S3 with a presigned URL.
 */
import { idToken } from './auth';
import { config } from './config';

const DB_NAME = 'gv-photos';
const STORE = 'pending';
export const URL_TTL_MS = 10 * 60 * 1000;

// ---------------------------------------------------------------------------------------------------------------------
// Pending blob store
// ---------------------------------------------------------------------------------------------------------------------
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function queuePhoto(id: string, blob: Blob): Promise<void> {
  await withStore('readwrite', (s) => s.put(blob, id));
}

export async function pendingPhotos(): Promise<{ id: string; blob: Blob }[]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const out: { id: string; blob: Blob }[] = [];
      const tx = db.transaction(STORE, 'readonly');
      const cur = tx.objectStore(STORE).openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) {
          out.push({ id: String(c.key), blob: c.value as Blob });
          c.continue();
        }
      };
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function removePending(id: string): Promise<void> {
  await withStore('readwrite', (s) => s.delete(id));
}

async function getPending(id: string): Promise<Blob | undefined> {
  return (await withStore('readonly', (s) => s.get(id))) as Blob | undefined;
}

// ---------------------------------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------------------------------
async function api<T>(method: 'POST' | 'DELETE', path: string, body: unknown): Promise<T> {
  const token = await idToken();
  const res = await fetch(`${config().apiUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Photo API error ${res.status}`);
  return (await res.json()) as T;
}

/** Uploads one photo and returns its S3 key. Throws on failure (the caller keeps it queued). */
export async function uploadPhoto(id: string, blob: Blob): Promise<string> {
  const { url, key, headers } = await api<{ url: string; key: string; headers: Record<string, string> }>(
    'POST',
    '/photos/upload-url',
    { id, bytes: blob.size },
  );
  const put = await fetch(url, { method: 'PUT', headers, body: blob });
  if (!put.ok) throw new Error(`Photo upload failed ${put.status}`);
  return key;
}

let flushing: Promise<number> | null = null;
/** Uploads every pending photo. Stops at the first failure and leaves the rest queued. Returns the uploaded count. */
export function flushPhotoQueue(): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    let n = 0;
    try {
      for (const p of await pendingPhotos()) {
        await uploadPhoto(p.id, p.blob);
        await removePending(p.id);
        n++;
      }
    } catch {
      // Offline or server error: try again on the next trigger.
    }
    return n;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Flush now, then again whenever the device comes online or the app returns to the foreground. */
export function watchPhotoQueue(): () => void {
  const run = () => void flushPhotoQueue();
  const onVisible = () => {
    if (document.visibilityState === 'visible') run();
  };
  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', onVisible);
  run();
  return () => {
    window.removeEventListener('online', run);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

const urlCache = new Map<string, { url: string; exp: number }>();
export function clearPhotoUrlCache(): void {
  urlCache.clear();
}

const idFromKey = (key: string) => key.slice(key.lastIndexOf('/') + 1).replace(/\.jpg$/, '');

/** A viewable URL: an object URL for a photo still waiting to upload, else a cached presigned GET link. */
export async function photoUrl(key: string): Promise<string> {
  try {
    const local = await getPending(idFromKey(key));
    if (local) return URL.createObjectURL(local);
  } catch {
    // IndexedDB unavailable: use the remote copy.
  }
  const hit = urlCache.get(key);
  const now = Date.now();
  if (hit && hit.exp > now) return hit.url;
  const { url } = await api<{ url: string }>('POST', '/photos/download-url', { key });
  urlCache.set(key, { url, exp: now + URL_TTL_MS });
  return url;
}

export async function deleteRemotePhoto(key: string): Promise<void> {
  await api<{ deleted: boolean }>('DELETE', '/photos', { key });
  urlCache.delete(key);
}
