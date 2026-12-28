import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearUploadCheckpoint,
  detectFileConflict,
  getProviderHealth,
  getSyncEvents,
  getSyncSummaryStats,
  getUploadCheckpoint,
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
import { putChunk } from '../storage';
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
});
