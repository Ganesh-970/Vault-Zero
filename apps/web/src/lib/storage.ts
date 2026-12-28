// Ultra-fast two-tier storage engine:
// L1: In-memory LRU blob cache (0ms instant opens & downloads)
// L2: IndexedDB encrypted chunk store (acts as simulated multi-cloud shards OR offline cloud mirror)

const DB_NAME = 'vaultzero_chunks_v1';
const DB_VERSION = 1;
const CHUNK_STORE = 'chunks'; // key: `${fileId}:${chunkIndex}` -> Uint8Array (AES-256-GCM ciphertext)
const HOT_STORE = 'hot_cache'; // key: fileId -> { bytes: Uint8Array; mimeType: string; cachedAt: number }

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

// L1 RAM cache (LRU capped at ~120 MB for blazing speed without eating memory)
const MAX_L1_BYTES = 120 * 1024 * 1024;
let l1Bytes = 0;
const l1Cache = new Map<string, { bytes: Uint8Array; mimeType: string }>();

export function getL1Cache(fileId: string): { bytes: Uint8Array; mimeType: string } | null {
  const hit = l1Cache.get(fileId);
  if (!hit) return null;
  // Refresh LRU order
  l1Cache.delete(fileId);
  l1Cache.set(fileId, hit);
  return hit;
}

export function setL1Cache(fileId: string, bytes: Uint8Array, mimeType: string): void {
  if (bytes.byteLength > MAX_L1_BYTES / 2) return;
  const prev = l1Cache.get(fileId);
  if (prev) {
    l1Bytes -= prev.bytes.byteLength;
    l1Cache.delete(fileId);
  }
  while (l1Bytes + bytes.byteLength > MAX_L1_BYTES && l1Cache.size > 0) {
    const oldestKey = l1Cache.keys().next().value;
    if (!oldestKey) break;
    const oldVal = l1Cache.get(oldestKey);
    if (oldVal) l1Bytes -= oldVal.bytes.byteLength;
    l1Cache.delete(oldestKey);
  }
  l1Cache.set(fileId, { bytes, mimeType });
  l1Bytes += bytes.byteLength;
}

export function evictL1File(fileId: string): void {
  const prev = l1Cache.get(fileId);
  if (prev) {
    l1Bytes -= prev.bytes.byteLength;
    l1Cache.delete(fileId);
  }
}

export function clearSafeFromL1(safeFileIds: string[]): void {
  for (const id of safeFileIds) evictL1File(id);
}

export async function putChunk(fileId: string, index: number, cipher: Uint8Array): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CHUNK_STORE, 'readwrite');
    tx.objectStore(CHUNK_STORE).put(cipher, `${fileId}:${index}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getChunk(fileId: string, index: number): Promise<Uint8Array | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CHUNK_STORE, 'readonly');
    const req = tx.objectStore(CHUNK_STORE).get(`${fileId}:${index}`);
    req.onsuccess = () => {
      const res = req.result;
      if (!res) resolve(null);
      else resolve(res instanceof Uint8Array ? res : new Uint8Array(res));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFileChunks(fileId: string, chunkCount: number): Promise<void> {
  evictL1File(fileId);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([CHUNK_STORE, HOT_STORE], 'readwrite');
    const cStore = tx.objectStore(CHUNK_STORE);
    for (let i = 0; i < chunkCount; i++) {
      cStore.delete(`${fileId}:${i}`);
    }
    tx.objectStore(HOT_STORE).delete(fileId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putHotCache(fileId: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  setL1Cache(fileId, bytes, mimeType);
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(HOT_STORE, 'readwrite');
    tx.objectStore(HOT_STORE).put({ bytes, mimeType, cachedAt: Date.now() }, fileId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getHotCache(fileId: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const l1 = getL1Cache(fileId);
  if (l1) return l1;
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(HOT_STORE, 'readonly');
    const req = tx.objectStore(HOT_STORE).get(fileId);
    req.onsuccess = () => {
      const val = req.result as { bytes: Uint8Array; mimeType: string } | undefined;
      if (!val) return resolve(null);
      const normalized = val.bytes instanceof Uint8Array ? val.bytes : new Uint8Array(val.bytes);
      setL1Cache(fileId, normalized, val.mimeType);
      resolve({ bytes: normalized, mimeType: val.mimeType });
    };
    req.onerror = () => resolve(null);
  });
}

export async function deleteHotCache(fileId: string): Promise<void> {
  evictL1File(fileId);
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(HOT_STORE, 'readwrite');
    tx.objectStore(HOT_STORE).delete(fileId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function getCacheStats(): { l1Entries: number; l1Bytes: number } {
  return { l1Entries: l1Cache.size, l1Bytes };
}
