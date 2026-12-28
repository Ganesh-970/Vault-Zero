// Ultra-fast two-tier storage engine STRICTLY ISOLATED PER USER (userId):
// L1: In-memory LRU blob cache keyed by `${userId}:${fileId}` (wiped completely on sign-out!)
// L2: IndexedDB encrypted chunk store keyed by `${userId}:${fileId}:${chunkIndex}`

const DB_NAME = 'vaultzero_chunks_v2';
const DB_VERSION = 1;
const CHUNK_STORE = 'chunks';
const HOT_STORE = 'hot_cache';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CHUNK_STORE)) {
        db.createObjectStore(CHUNK_STORE);
      }
      if (!db.objectStoreNames.contains(HOT_STORE)) {
        db.createObjectStore(HOT_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const MAX_L1_BYTES = 120 * 1024 * 1024;
let l1Bytes = 0;
const l1Cache = new Map<string, { bytes: Uint8Array; mimeType: string }>();

const uKey = (userId: string, fileId: string) => `${userId}::${fileId}`;
const cKey = (userId: string, fileId: string, index: number) => `${userId}::${fileId}::${index}`;

export function getL1Cache(userId: string, fileId: string): { bytes: Uint8Array; mimeType: string } | null {
  const k = uKey(userId, fileId);
  const hit = l1Cache.get(k);
  if (!hit) return null;
  l1Cache.delete(k);
  l1Cache.set(k, hit);
  return hit;
}

export function setL1Cache(userId: string, fileId: string, bytes: Uint8Array, mimeType: string): void {
  if (bytes.byteLength > MAX_L1_BYTES / 2) return;
  const k = uKey(userId, fileId);
  const prev = l1Cache.get(k);
  if (prev) {
    l1Bytes -= prev.bytes.byteLength;
    l1Cache.delete(k);
  }
  while (l1Bytes + bytes.byteLength > MAX_L1_BYTES && l1Cache.size > 0) {
    const oldestKey = l1Cache.keys().next().value;
    if (!oldestKey) break;
    const oldVal = l1Cache.get(oldestKey);
    if (oldVal) l1Bytes -= oldVal.bytes.byteLength;
    l1Cache.delete(oldestKey);
  }
  l1Cache.set(k, { bytes, mimeType });
  l1Bytes += bytes.byteLength;
}

export function evictL1File(userId: string, fileId: string): void {
  const k = uKey(userId, fileId);
  const prev = l1Cache.get(k);
  if (prev) {
    l1Bytes -= prev.bytes.byteLength;
    l1Cache.delete(k);
  }
}

export function clearSafeFromL1(userId: string, safeFileIds: string[]): void {
  for (const id of safeFileIds) evictL1File(userId, id);
}

/** Wipe 100% of decrypted blobs from RAM on sign-out or account switch */
export function clearAllL1Cache(): void {
  l1Cache.clear();
  l1Bytes = 0;
}

export async function putChunk(userId: string, fileId: string, index: number, cipher: Uint8Array): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CHUNK_STORE, 'readwrite');
    tx.objectStore(CHUNK_STORE).put(cipher, cKey(userId, fileId, index));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getChunk(userId: string, fileId: string, index: number): Promise<Uint8Array | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CHUNK_STORE, 'readonly');
    const req = tx.objectStore(CHUNK_STORE).get(cKey(userId, fileId, index));
    req.onsuccess = () => {
      const res = req.result;
      if (!res) resolve(null);
      else resolve(res instanceof Uint8Array ? res : new Uint8Array(res));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFileChunks(userId: string, fileId: string, chunkCount: number): Promise<void> {
  evictL1File(userId, fileId);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([CHUNK_STORE, HOT_STORE], 'readwrite');
    const cStore = tx.objectStore(CHUNK_STORE);
    for (let i = 0; i < chunkCount; i++) {
      cStore.delete(cKey(userId, fileId, i));
    }
    tx.objectStore(HOT_STORE).delete(uKey(userId, fileId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putHotCache(userId: string, fileId: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  setL1Cache(userId, fileId, bytes, mimeType);
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(HOT_STORE, 'readwrite');
    tx.objectStore(HOT_STORE).put({ bytes, mimeType, cachedAt: Date.now() }, uKey(userId, fileId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getHotCache(userId: string, fileId: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const l1 = getL1Cache(userId, fileId);
  if (l1) return l1;
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(HOT_STORE, 'readonly');
    const req = tx.objectStore(HOT_STORE).get(uKey(userId, fileId));
    req.onsuccess = () => {
      const val = req.result as { bytes: Uint8Array; mimeType: string } | undefined;
      if (!val) return resolve(null);
      const normalized = val.bytes instanceof Uint8Array ? val.bytes : new Uint8Array(val.bytes);
      setL1Cache(userId, fileId, normalized, val.mimeType);
      resolve({ bytes: normalized, mimeType: val.mimeType });
    };
    req.onerror = () => resolve(null);
  });
}

export async function deleteHotCache(userId: string, fileId: string): Promise<void> {
  evictL1File(userId, fileId);
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(HOT_STORE, 'readwrite');
    tx.objectStore(HOT_STORE).delete(uKey(userId, fileId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function getCacheStats(): { l1Entries: number; l1Bytes: number } {
  return { l1Entries: l1Cache.size, l1Bytes };
}
