// Multi-cloud synchronization reliability engine:
// - Automatic retry with exponential backoff + jitter
// - Token expiry detection (HTTP 401 -> TokenExpiredError)
// - Upload resume checkpoints persisted per user in IndexedDB
// - Sync conflict detection & resolution (keep_local | keep_remote | keep_both)
// - Provider health monitoring & ring-buffer observability event log

import type { ChunkRef, CloudProviderId, FileItem } from '../types';

export type ProviderHealthStatus = 'healthy' | 'degraded' | 'token_expired' | 'offline';

export interface ProviderHealth {
  provider: CloudProviderId;
  status: ProviderHealthStatus;
  successCount: number;
  errorCount: number;
  retryCount: number;
  consecutiveFailures: number;
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  lastError: string | null;
  lastCheckedAt: number | null;
  tokenExpiredAt: number | null;
}

export type SyncEventKind =
  | 'upload'
  | 'download'
  | 'retry'
  | 'resume'
  | 'token_expired'
  | 'conflict'
  | 'integrity_ok'
  | 'integrity_fail'
  | 'error';

export interface SyncEvent {
  id: string;
  timestamp: number;
  kind: SyncEventKind;
  provider?: CloudProviderId;
  fileName?: string;
  message: string;
  latencyMs?: number;
}

export interface UploadCheckpoint {
  userId: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  totalBytes: number;
  chunkSize: number;
  totalChunks: number;
  sha256: string;
  inSafe: boolean;
  completedChunks: Record<number, ChunkRef>;
  updatedAt: number;
}

export type ConflictResolution = 'keep_local' | 'keep_remote' | 'keep_both';

export interface SyncConflict {
  id: string;
  fileId: string;
  fileName: string;
  local: FileItem;
  remote: FileItem;
  reason: string;
  detectedAt: number;
}

export class TokenExpiredError extends Error {
  public readonly provider: CloudProviderId;
  public readonly statusCode: number;

  constructor(provider: CloudProviderId, statusCode = 401, message?: string) {
    super(message || `${provider} access token expired (HTTP ${statusCode}). Please reconnect.`);
    this.name = 'TokenExpiredError';
    this.provider = provider;
    this.statusCode = statusCode;
  }
}

export class IntegrityError extends Error {
  public readonly fileId: string;
  public readonly expectedHash: string;
  public readonly actualHash: string;

  constructor(fileId: string, expectedHash: string, actualHash: string) {
    super(`Integrity check failed for ${fileId}: expected SHA-256 ${expectedHash.slice(0, 12)}..., got ${actualHash.slice(0, 12)}...`);
    this.name = 'IntegrityError';
    this.fileId = fileId;
    this.expectedHash = expectedHash;
    this.actualHash = actualHash;
  }
}

// ---- Observability: Provider Health & Event Log ----

const ALL_PROVIDERS: CloudProviderId[] = ['gdrive', 'onedrive', 'r2', 'b2', 'dropbox'];
const MAX_EVENTS = 100;

function createEmptyHealth(provider: CloudProviderId): ProviderHealth {
  return {
    provider,
    status: 'healthy',
    successCount: 0,
    errorCount: 0,
    retryCount: 0,
    consecutiveFailures: 0,
    lastLatencyMs: null,
    avgLatencyMs: null,
    lastError: null,
    lastCheckedAt: null,
    tokenExpiredAt: null,
  };
}

const healthMap = new Map<CloudProviderId, ProviderHealth>(
  ALL_PROVIDERS.map((p) => [p, createEmptyHealth(p)])
);
const eventLog: SyncEvent[] = [];
const listeners = new Set<() => void>();

function emitUpdate(): void {
  for (const l of listeners) {
    try {
      l();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeSyncObservability(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProviderHealth(provider: CloudProviderId): ProviderHealth {
  const existing = healthMap.get(provider);
  if (existing) return { ...existing };
  const created = createEmptyHealth(provider);
  healthMap.set(provider, created);
  return { ...created };
}

export function getAllProviderHealth(): ProviderHealth[] {
  return ALL_PROVIDERS.map((p) => getProviderHealth(p));
}

export function resetProviderHealth(provider?: CloudProviderId): void {
  if (provider) {
    healthMap.set(provider, createEmptyHealth(provider));
  } else {
    for (const p of ALL_PROVIDERS) healthMap.set(p, createEmptyHealth(p));
    eventLog.length = 0;
  }
  emitUpdate();
}

export function logSyncEvent(event: Omit<SyncEvent, 'id' | 'timestamp'>): SyncEvent {
  const entry: SyncEvent = {
    ...event,
    id: `ev_${Date.now()}_${Math.random().toString(16).slice(2, 7)}`,
    timestamp: Date.now(),
  };
  eventLog.unshift(entry);
  if (eventLog.length > MAX_EVENTS) eventLog.length = MAX_EVENTS;
  emitUpdate();
  return entry;
}

export function getSyncEvents(limit = 30): SyncEvent[] {
  return eventLog.slice(0, limit).map((e) => ({ ...e }));
}

export function recordProviderSuccess(provider: CloudProviderId, latencyMs: number): void {
  const current = healthMap.get(provider) || createEmptyHealth(provider);
  const nextSuccess = current.successCount + 1;
  const roundedLatency = Math.max(0.1, Number(latencyMs.toFixed(1)));
  const avg =
    current.avgLatencyMs === null
      ? roundedLatency
      : Number(((current.avgLatencyMs * current.successCount + roundedLatency) / nextSuccess).toFixed(1));

  healthMap.set(provider, {
    ...current,
    status: 'healthy',
    successCount: nextSuccess,
    consecutiveFailures: 0,
    lastLatencyMs: roundedLatency,
    avgLatencyMs: avg,
    lastError: null,
    lastCheckedAt: Date.now(),
    tokenExpiredAt: null,
  });
  emitUpdate();
}

export function recordProviderFailure(
  provider: CloudProviderId,
  err: unknown,
  opts?: { isTokenExpired?: boolean; isRetry?: boolean }
): void {
  const current = healthMap.get(provider) || createEmptyHealth(provider);
  const message = err instanceof Error ? err.message : String(err);
  const isTokenExpired = opts?.isTokenExpired || err instanceof TokenExpiredError;
  const nextFailures = current.consecutiveFailures + 1;

  const status: ProviderHealthStatus = isTokenExpired
    ? 'token_expired'
    : nextFailures >= 3
      ? 'offline'
      : 'degraded';

  healthMap.set(provider, {
    ...current,
    status,
    errorCount: current.errorCount + 1,
    retryCount: current.retryCount + (opts?.isRetry ? 1 : 0),
    consecutiveFailures: nextFailures,
    lastError: message,
    lastCheckedAt: Date.now(),
    tokenExpiredAt: isTokenExpired ? Date.now() : current.tokenExpiredAt,
  });
  emitUpdate();
}

export function recordProviderRetry(provider: CloudProviderId, fileName?: string, attempt = 1, delayMs = 0): void {
  const current = healthMap.get(provider) || createEmptyHealth(provider);
  healthMap.set(provider, {
    ...current,
    retryCount: current.retryCount + 1,
  });
  logSyncEvent({
    kind: 'retry',
    provider,
    fileName,
    message: `Retrying ${provider} (attempt ${attempt}) in ${Math.round(delayMs)} ms`,
  });
}

// ---- Automatic Retry with Exponential Backoff ----

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  provider?: CloudProviderId;
  fileName?: string;
  shouldRetry?: (err: unknown, attempt: number) => boolean;
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
  /** Optional custom sleeper (useful for deterministic fast unit tests) */
  sleep?: (ms: number) => Promise<void>;
}

function defaultShouldRetry(err: unknown): boolean {
  if (err instanceof TokenExpiredError) return false;
  if (err instanceof IntegrityError) return false;
  const msg = err instanceof Error ? err.message : String(err);
  // Do not retry permanent client errors (400, 401, 403, 404)
  if (/\b(400|401|403|404)\b/.test(msg)) return false;
  return true;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retryWithBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryOptions = {}
): Promise<{ value: T; attempts: number; retries: number }> {
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
  const baseDelayMs = Math.max(0, opts.baseDelayMs ?? 150);
  const maxDelayMs = Math.max(baseDelayMs, opts.maxDelayMs ?? 4_000);
  const jitterRatio = opts.jitterRatio ?? 0.2;
  const shouldRetry = opts.shouldRetry ?? defaultShouldRetry;
  const sleep = opts.sleep ?? defaultSleep;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await fn(attempt);
      return { value, attempts: attempt, retries: attempt - 1 };
    } catch (err) {
      lastErr = err;
      if (attempt >= maxAttempts || !shouldRetry(err, attempt)) {
        throw err;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = exp * jitterRatio * (Math.random() * 2 - 1);
      const delayMs = Math.max(0, Math.round(exp + jitter));
      if (opts.provider) {
        recordProviderRetry(opts.provider, opts.fileName, attempt + 1, delayMs);
      }
      opts.onRetry?.(err, attempt, delayMs);
      await sleep(delayMs);
    }
  }
  throw lastErr;
}

// ---- Resumable Upload Checkpoints (IndexedDB, per-user isolated) ----

const SYNC_DB_NAME = 'vaultzero_sync_v1';
const CHECKPOINT_STORE = 'upload_checkpoints';

function openSyncDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SYNC_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CHECKPOINT_STORE)) {
        db.createObjectStore(CHECKPOINT_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const cpKey = (userId: string, fileId: string) => `${userId}::${fileId}`;

export async function saveUploadCheckpoint(cp: UploadCheckpoint): Promise<void> {
  try {
    const db = await openSyncDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHECKPOINT_STORE, 'readwrite');
      tx.objectStore(CHECKPOINT_STORE).put({ ...cp, updatedAt: Date.now() }, cpKey(cp.userId, cp.fileId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal if IndexedDB is restricted
  }
}

export async function getUploadCheckpoint(userId: string, fileId: string): Promise<UploadCheckpoint | null> {
  try {
    const db = await openSyncDB();
    return await new Promise<UploadCheckpoint | null>((resolve) => {
      const tx = db.transaction(CHECKPOINT_STORE, 'readonly');
      const req = tx.objectStore(CHECKPOINT_STORE).get(cpKey(userId, fileId));
      req.onsuccess = () => resolve((req.result as UploadCheckpoint | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function clearUploadCheckpoint(userId: string, fileId: string): Promise<void> {
  try {
    const db = await openSyncDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CHECKPOINT_STORE, 'readwrite');
      tx.objectStore(CHECKPOINT_STORE).delete(cpKey(userId, fileId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal
  }
}

export async function listUploadCheckpoints(userId: string): Promise<UploadCheckpoint[]> {
  try {
    const db = await openSyncDB();
    const prefix = `${userId}::`;
    return await new Promise<UploadCheckpoint[]>((resolve) => {
      const tx = db.transaction(CHECKPOINT_STORE, 'readonly');
      const req = tx.objectStore(CHECKPOINT_STORE).openCursor();
      const out: UploadCheckpoint[] = [];
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return resolve(out);
        if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
          out.push(cursor.value as UploadCheckpoint);
        }
        cursor.continue();
      };
      req.onerror = () => resolve(out);
    });
  } catch {
    return [];
  }
}

// ---- Sync Conflict Detection & Resolution ----

const activeConflicts = new Map<string, SyncConflict>();

export function detectFileConflict(local: FileItem, remote: FileItem): SyncConflict | null {
  if (local.id !== remote.id) return null;
  // Identical content -> no conflict
  if (local.sha256 === remote.sha256) return null;

  const localVer = local.version ?? 1;
  const remoteVer = remote.version ?? 1;

  // Clear fast-forward: remote strictly newer version AND strictly newer timestamp
  if (remoteVer > localVer && remote.updatedAt > local.updatedAt && local.etag && remote.etag && local.etag !== remote.etag) {
    return null;
  }

  const reason =
    localVer === remoteVer
      ? `Both local and remote modified "${local.name}" at version v${localVer} with different SHA-256 checksums.`
      : `Divergent versions detected (local v${localVer} vs remote v${remoteVer}) with different SHA-256 checksums.`;

  return {
    id: `cf_${local.id}_${Date.now()}`,
    fileId: local.id,
    fileName: local.name,
    local,
    remote,
    reason,
    detectedAt: Date.now(),
  };
}

export function resolveFileConflict(
  conflict: SyncConflict,
  strategy: ConflictResolution
): { primary: FileItem; extraCopy?: FileItem } {
  const nextVersion = Math.max(conflict.local.version ?? 1, conflict.remote.version ?? 1) + 1;
  if (strategy === 'keep_local') {
    return {
      primary: {
        ...conflict.local,
        version: nextVersion,
        updatedAt: Math.max(conflict.local.updatedAt, Date.now()),
      },
    };
  }
  if (strategy === 'keep_remote') {
    return {
      primary: {
        ...conflict.remote,
        version: nextVersion,
        updatedAt: Math.max(conflict.remote.updatedAt, Date.now()),
      },
    };
  }
  // keep_both: preserve remote as original, save local as a separate conflict copy
  const dot = conflict.local.name.lastIndexOf('.');
  const copyName =
    dot > 0
      ? `${conflict.local.name.slice(0, dot)} (conflict copy)${conflict.local.name.slice(dot)}`
      : `${conflict.local.name} (conflict copy)`;
  return {
    primary: {
      ...conflict.remote,
      version: nextVersion,
    },
    extraCopy: {
      ...conflict.local,
      id: `${conflict.local.id}_copy_${Date.now().toString(36)}`,
      name: copyName,
      version: 1,
      updatedAt: Date.now(),
    },
  };
}

export function recordConflict(conflict: SyncConflict): void {
  activeConflicts.set(conflict.fileId, conflict);
  logSyncEvent({
    kind: 'conflict',
    fileName: conflict.fileName,
    message: conflict.reason,
  });
}

export function dismissConflict(fileId: string): void {
  activeConflicts.delete(fileId);
  emitUpdate();
}

export function listConflicts(): SyncConflict[] {
  return Array.from(activeConflicts.values());
}

export function getSyncSummaryStats(): {
  totalRetries: number;
  totalErrors: number;
  totalSuccesses: number;
  expiredProviders: CloudProviderId[];
  conflictCount: number;
  integrityFailures: number;
} {
  let totalRetries = 0;
  let totalErrors = 0;
  let totalSuccesses = 0;
  const expiredProviders: CloudProviderId[] = [];
  for (const h of healthMap.values()) {
    totalRetries += h.retryCount;
    totalErrors += h.errorCount;
    totalSuccesses += h.successCount;
    if (h.status === 'token_expired') expiredProviders.push(h.provider);
  }
  const integrityFailures = eventLog.filter((e) => e.kind === 'integrity_fail').length;
  return {
    totalRetries,
    totalErrors,
    totalSuccesses,
    expiredProviders,
    conflictCount: activeConflicts.size,
    integrityFailures,
  };
}
