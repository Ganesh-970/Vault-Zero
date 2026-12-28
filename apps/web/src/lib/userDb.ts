// Dedicated VaultZero client-side IndexedDB database (vaultzero_db_v3)
// Strictly isolates EVERY user's files, folders, shares, clouds, safe metadata & settings
// by deterministic userId (sha256 of normalized email). Zero cross-user leakage possible!

import type {
  AutoSyncConfig,
  AutoSyncLogEntry,
  CloudAccount,
  DeviceSession,
  FileItem,
  FolderItem,
  SafeMeta,
  ShareRecord,
  StorageSettings,
} from '../types';

export interface UserVaultRecord {
  userId: string;
  files: FileItem[];
  folders: FolderItem[];
  cloudAccounts: CloudAccount[];
  shares: ShareRecord[];
  autoSync: AutoSyncConfig;
  syncLog: AutoSyncLogEntry[];
  settings: StorageSettings;
  devices: DeviceSession[];
  safeMeta: SafeMeta | null;
  lastIndexSyncAt: number | null;
  updatedAt: number;
}

const DB_NAME = 'vaultzero_db_v3';
const DB_VERSION = 1;
const VAULT_STORE = 'user_vaults'; // keyPath: 'userId'

let dbPromise: Promise<IDBDatabase> | null = null;

function openUserDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VAULT_STORE)) {
        db.createObjectStore(VAULT_STORE, { keyPath: 'userId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function loadUserVault(userId: string): Promise<UserVaultRecord | null> {
  const db = await openUserDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE, 'readonly');
    const req = tx.objectStore(VAULT_STORE).get(userId);
    req.onsuccess = () => resolve((req.result as UserVaultRecord) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUserVault(record: UserVaultRecord): Promise<void> {
  const db = await openUserDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE, 'readwrite');
    tx.objectStore(VAULT_STORE).put({ ...record, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteUserVault(userId: string): Promise<void> {
  const db = await openUserDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE, 'readwrite');
    tx.objectStore(VAULT_STORE).delete(userId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
