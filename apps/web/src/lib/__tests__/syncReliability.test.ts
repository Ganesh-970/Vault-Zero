import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearUploadCheckpoint,
  detectFileConflict,
  getProviderHealth,
  getSyncEvents,
  getSyncSummaryStats,
  getUploadCheckpoint,
  IntegrityError,
  recordProviderFailure,
  recordProviderSuccess,
  resetProviderHealth,
  resolveFileConflict,
  retryWithBackoff,
  saveUploadCheckpoint,
  TokenExpiredError,
} from '../syncReliability';
import {
  createDefaultCloudAccounts,
  DEFAULT_CHUNK_SIZE,
  downloadAndDecryptFile,
  encryptAndUploadFile,
} from '../cloudEngine';
import { encryptBytes, generateDataKey, sha256Hex } from '../crypto';
import { putChunk, putHotCache } from '../storage';
import type { FileItem } from '../../types';

function makeFileItem(overrides: Partial<FileItem> = {}): FileItem {
  return {
    id: 'f_sync_1',
    name: 'report.pdf',
    folderId: null,
    mimeType: 'application/pdf',
    category: 'document',
    sizeBytes: 1024,
    sha256: 'aaaa'.repeat(16),
    createdAt: 1000,
    updatedAt: 2000,
    inSafe: false,
    starred: false,
    trashed: false,
    chunkCount: 1,
    chunks: [],
    version: 1,
    ...overrides,
  };
}

describe('multi-cloud sync reliability engine', () => {
  beforeEach(() => {
    resetProviderHealth();
  });

  it('retries transient failures with exponential backoff and succeeds', async () => {
    let calls = 0;
    const delays: number[] = [];
    const res = await retryWithBackoff(
      async () => {
        calls++;
        if (calls < 3) throw new Error('HTTP 503 Service Unavailable');
        return 'ok';
      },
      {
        maxAttempts: 4,
        baseDelayMs: 100,
        jitterRatio: 0,
        provider: 'gdrive',
        fileName: 'photo.jpg',
        sleep: async (ms) => {
          delays.push(ms);
        },
      }
    );

    expect(res.value).toBe('ok');
    expect(res.attempts).toBe(3);
    expect(res.retries).toBe(2);
    expect(delays).toEqual([100, 200]); // 100ms -> 200ms exponential backoff
    expect(getProviderHealth('gdrive').retryCount).toBe(2);
    expect(getSyncEvents(5).some((e) => e.kind === 'retry')).toBe(true);
  });

  it('stops retrying immediately on TokenExpiredError (HTTP 401) and marks provider token_expired', async () => {
    let calls = 0;
    await expect(
      retryWithBackoff(
        async () => {
          calls++;
          throw new TokenExpiredError('onedrive', 401);
        },
        {
          maxAttempts: 5,
          baseDelayMs: 10,
          provider: 'onedrive',
          sleep: async () => {},
        }
      )
    ).rejects.toThrow(TokenExpiredError);

    expect(calls).toBe(1);
    recordProviderFailure('onedrive', new TokenExpiredError('onedrive'), { isTokenExpired: true });
    expect(getProviderHealth('onedrive').status).toBe('token_expired');
    expect(getSyncSummaryStats().expiredProviders).toContain('onedrive');
  });

  it('tracks provider health transitions (healthy -> degraded -> offline -> healthy)', () => {
    expect(getProviderHealth('r2').status).toBe('healthy');
    recordProviderFailure('r2', new Error('timeout 1'));
    expect(getProviderHealth('r2').status).toBe('degraded');
    recordProviderFailure('r2', new Error('timeout 2'));
    expect(getProviderHealth('r2').status).toBe('degraded');
    recordProviderFailure('r2', new Error('timeout 3'));
    expect(getProviderHealth('r2').status).toBe('offline');
    expect(getProviderHealth('r2').consecutiveFailures).toBe(3);

    recordProviderSuccess('r2', 18.5);
    const recovered = getProviderHealth('r2');
    expect(recovered.status).toBe('healthy');
    expect(recovered.consecutiveFailures).toBe(0);
    expect(recovered.lastLatencyMs).toBe(18.5);
  });

  it('resumes an interrupted multi-chunk upload from checkpoint without re-uploading completed chunks', async () => {
    const userId = 'u_resume_test';
    const fileId = 'vz_resume_file';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const totalBytes = DEFAULT_CHUNK_SIZE * 2 + 200;
    const payload = new Uint8Array(totalBytes);
    for (let i = 0; i < totalBytes; i++) payload[i] = (i * 19 + 3) & 255;
    const sha256 = await sha256Hex(payload);

    // Pre-seed chunk 0 as if the upload crashed after chunk 0 completed
    const chunk0Plain = payload.subarray(0, DEFAULT_CHUNK_SIZE);
    const { cipher, ivHex } = await encryptBytes(key, chunk0Plain);
    await putChunk(userId, fileId, 0, cipher);
    await saveUploadCheckpoint({
      userId,
      fileId,
      fileName: 'big_movie.mp4',
      mimeType: 'video/mp4',
      totalBytes,
      chunkSize: DEFAULT_CHUNK_SIZE,
      totalChunks: 3,
      sha256,
      inSafe: false,
      completedChunks: {
        0: {
          index: 0,
          cloudAccountId: clouds[0].id,
          provider: clouds[0].provider,
          sizeBytes: chunk0Plain.byteLength,
          cipherSizeBytes: cipher.byteLength,
          ivHex,
        },
      },
      updatedAt: Date.now(),
    });

    let reportedResumed = 0;
    const item = await encryptAndUploadFile({
      userId,
      id: fileId,
      fileName: 'big_movie.mp4',
      mimeType: 'video/mp4',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
      resumeFromCheckpoint: true,
      onProgress: (job) => {
        if (job.resumedChunks) reportedResumed = job.resumedChunks;
      },
    });

    expect(reportedResumed).toBe(1);
    expect(item.chunkCount).toBe(3);
    // Checkpoint must be cleared on completion
    expect(await getUploadCheckpoint(userId, fileId)).toBeNull();
    // Final reconstructed file must be bit-for-bit identical and SHA-256 verified
    const dec = await downloadAndDecryptFile({ userId, item, key, bypassCache: true });
    expect(dec.integrityVerified).toBe(true);
    expect(dec.bytes).toEqual(payload);
    await clearUploadCheckpoint(userId, fileId);
  });

  it('detects divergent sync conflicts and resolves via keep_local, keep_remote, and keep_both', () => {
    const local = makeFileItem({ sha256: '1111'.repeat(16), version: 2, updatedAt: 2000 });
    const remoteSame = makeFileItem({ sha256: '1111'.repeat(16), version: 2, updatedAt: 2000 });
    expect(detectFileConflict(local, remoteSame)).toBeNull();

    const remoteDivergent = makeFileItem({ sha256: '2222'.repeat(16), version: 2, updatedAt: 2500 });
    const conflict = detectFileConflict(local, remoteDivergent);
    expect(conflict).not.toBeNull();

    const rLocal = resolveFileConflict(conflict!, 'keep_local');
    expect(rLocal.primary.sha256).toBe(local.sha256);
    expect(rLocal.primary.version).toBe(3);
    expect(rLocal.extraCopy).toBeUndefined();

    const rRemote = resolveFileConflict(conflict!, 'keep_remote');
    expect(rRemote.primary.sha256).toBe(remoteDivergent.sha256);
    expect(rRemote.primary.version).toBe(3);

    const rBoth = resolveFileConflict(conflict!, 'keep_both');
    expect(rBoth.primary.sha256).toBe(remoteDivergent.sha256);
    expect(rBoth.extraCopy).toBeDefined();
    expect(rBoth.extraCopy!.name).toBe('report (conflict copy).pdf');
    expect(rBoth.extraCopy!.sha256).toBe(local.sha256);
  });

  it('recovers cleanly after expired OAuth token (401 -> token_expired -> re-authenticated healthy)', async () => {
    const origFetch = globalThis.fetch;
    try {
      const clouds = createDefaultCloudAccounts().map((c) =>
        c.provider === 'gdrive' ? { ...c, isRealConnection: true, accessToken: 'expired_tok' } : c
      );
      const key = await generateDataKey();
      const payload = new TextEncoder().encode('resume-after-reauth');

      // Step 1: Expired token returns HTTP 401 -> local vault keeps file safe & provider marked token_expired
      globalThis.fetch = async () => new Response('Unauthorized', { status: 401 });
      const item = await encryptAndUploadFile({
        userId: 'u_reauth_test',
        fileName: 'reauth.txt',
        mimeType: 'text/plain',
        bytes: payload,
        folderId: null,
        inSafe: false,
        key,
        cloudAccounts: clouds,
        googleAccessToken: 'expired_tok',
        retrySleep: async () => {},
      });
      expect(getProviderHealth('gdrive').status).toBe('token_expired');

      // Step 2: User refreshes token -> upload succeeds and provider health resets to healthy
      globalThis.fetch = async () => new Response(JSON.stringify({ id: 'drive_new_ok' }), { status: 200 });
      const freshClouds = clouds.map((c) =>
        c.provider === 'gdrive' ? { ...c, accessToken: 'fresh_tok' } : c
      );
      const item2 = await encryptAndUploadFile({
        userId: 'u_reauth_test',
        fileName: 'reauth2.txt',
        mimeType: 'text/plain',
        bytes: payload,
        folderId: null,
        inSafe: false,
        key,
        cloudAccounts: freshClouds,
        googleAccessToken: 'fresh_tok',
        retrySleep: async () => {},
      });
      expect(getProviderHealth('gdrive').status).toBe('healthy');
      expect(item2.sha256).toBe(item.sha256);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('handles duplicate uploads idempotently (identical SHA-256 detected, zero false conflict)', async () => {
    const userId = 'u_dup_test';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const bytes = new TextEncoder().encode('same-family-photo-bytes');

    const up1 = await encryptAndUploadFile({
      userId,
      id: 'dup_file_1',
      fileName: 'photo.jpg',
      mimeType: 'image/jpeg',
      bytes,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });
    const up2 = await encryptAndUploadFile({
      userId,
      id: 'dup_file_2',
      fileName: 'photo_copy.jpg',
      mimeType: 'image/jpeg',
      bytes,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });
    // Matching SHA-256 enables zero-knowledge duplicate detection
    expect(up1.sha256).toBe(up2.sha256);
    // Re-uploading same fileId with identical content produces zero sync conflict
    expect(detectFileConflict(up1, { ...up2, id: up1.id })).toBeNull();
  });

  it('detects simultaneous edits from multiple devices and preserves both versions', () => {
    const deviceA = makeFileItem({
      id: 'shared_notes',
      name: 'notes.md',
      sha256: 'aaaa'.repeat(16),
      version: 1,
      updatedAt: 5000,
    });
    const deviceB = makeFileItem({
      id: 'shared_notes',
      name: 'notes.md',
      sha256: 'bbbb'.repeat(16),
      version: 1,
      updatedAt: 5002, // 2ms apart concurrent edit
    });
    const conflict = detectFileConflict(deviceA, deviceB);
    expect(conflict).not.toBeNull();

    const resolved = resolveFileConflict(conflict!, 'keep_both');
    expect(resolved.primary.sha256).toBe(deviceB.sha256);
    expect(resolved.extraCopy?.sha256).toBe(deviceA.sha256);
    expect(resolved.extraCopy?.name).toBe('notes (conflict copy).md');
  });

  it('evicts corrupted hot cache entry, recovers from intact chunks, and rejects tampered manifest', async () => {
    const userId = 'u_corrupt_cache';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const bytes = new TextEncoder().encode('verified-clean-document-data');

    const item = await encryptAndUploadFile({
      userId,
      fileName: 'clean.txt',
      mimeType: 'text/plain',
      bytes,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });

    // Corrupt ONLY the hot cache copy (intact encrypted chunks remain in IndexedDB)
    const poisoned = new Uint8Array(bytes);
    poisoned[0] ^= 0xff;
    await putHotCache(userId, item.id, poisoned, item.mimeType);

    // Download detects bad cached SHA-256, evicts cache, falls back to clean chunks, and returns verified bytes
    const recovered = await downloadAndDecryptFile({ userId, item, key, bypassCache: false });
    expect(recovered.integrityVerified).toBe(true);
    expect(recovered.bytes).toEqual(bytes);
    expect(getSyncEvents(10).some((e) => e.kind === 'integrity_fail')).toBe(true);

    // Tampered manifest hash MUST throw IntegrityError
    await expect(
      downloadAndDecryptFile({
        userId,
        item: { ...item, sha256: 'f'.repeat(64) },
        key,
        bypassCache: true,
      })
    ).rejects.toThrow(IntegrityError);
  });

  it('survives complete remote provider outage (HTTP 503 x3 -> offline) via local encrypted vault', async () => {
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => new Response('Service Unavailable', { status: 503 });
      const clouds = createDefaultCloudAccounts().map((c) =>
        c.provider === 'gdrive' ? { ...c, isRealConnection: true, accessToken: 'tok_live' } : c
      );
      const key = await generateDataKey();
      const payload = new Uint8Array(DEFAULT_CHUNK_SIZE + 512).fill(7);

      const item = await encryptAndUploadFile({
        userId: 'u_outage_test',
        fileName: 'outage_resilient.bin',
        mimeType: 'application/octet-stream',
        bytes: payload,
        folderId: null,
        inSafe: false,
        key,
        cloudAccounts: clouds,
        googleAccessToken: 'tok_live',
        retrySleep: async () => {},
      });

      const out = await downloadAndDecryptFile({
        userId: 'u_outage_test',
        item,
        key,
        bypassCache: true,
        googleAccessToken: 'tok_live',
        retrySleep: async () => {},
      });
      expect(out.integrityVerified).toBe(true);
      expect(out.bytes).toEqual(payload);
      // Multiple failed chunks push provider status to degraded or offline
      expect(['degraded', 'offline']).toContain(getProviderHealth('gdrive').status);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
