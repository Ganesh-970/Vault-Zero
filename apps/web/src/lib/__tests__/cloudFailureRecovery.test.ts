import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createDefaultCloudAccounts,
  downloadAndDecryptFile,
  encryptAndUploadFile,
} from '../cloudEngine';
import { generateDataKey, sha256Hex } from '../crypto';
import { deleteHotCache, putChunk } from '../storage';
import { createAccount, verifyAccountPassword } from '../auth';

const origFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = origFetch;
  vi.restoreAllMocks();
});

describe('end-to-end cloud-provider failure & recovery tests', () => {
  it('survives primary Google Drive HTTP 500 on upload via encrypted local fallback', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Internal Error', { status: 500 }));
    const clouds = createDefaultCloudAccounts('fail@gmail.com').map((c) =>
      c.provider === 'gdrive' ? { ...c, isRealConnection: true, accessToken: 'tok_live' } : c
    );
    const key = await generateDataKey();
    const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const item = await encryptAndUploadFile({
      userId: 'u_fail_500',
      fileName: 'resilient.bin',
      mimeType: 'application/octet-stream',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
      googleAccessToken: 'tok_live',
    });

    const out = await downloadAndDecryptFile({
      userId: 'u_fail_500',
      item,
      key,
      bypassCache: true,
      googleAccessToken: 'tok_live',
    });
    expect(out.bytes).toEqual(payload);
  });

  it('fails over from HTTP 503 primary cloud download to replica copy with verified SHA-256', async () => {
    const userId = 'u_replica_failover';
    const key = await generateDataKey();
    const payload = new Uint8Array([42, 43, 44, 45, 46, 47, 48, 49]);
    const hash = await sha256Hex(payload);

    // Upload normally to local chunk store first so we have real AES-256-GCM ciphertext
    const clouds = createDefaultCloudAccounts();
    const item = await encryptAndUploadFile({
      userId,
      fileName: 'mirrored.bin',
      mimeType: 'application/octet-stream',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
      redundancy: true,
    });
    expect(item.chunks[0].replicaCloudAccountId).toBeTruthy();

    // Simulate remote primary returning HTTP 503 while replica succeeds
    await deleteHotCache(userId, item.id);
    const simulatedItem = {
      ...item,
      chunks: item.chunks.map((c) => ({
        ...c,
        provider: 'gdrive' as const,
        remoteId: 'primary_down',
        replicaProvider: 'gdrive' as const,
        replicaRemoteId: 'replica_ok',
      })),
    };

    // Grab valid ciphertext from IndexedDB to serve from replica
    const { getChunk } = await import('../storage');
    const validCipher = await getChunk(userId, item.id, 0);

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('primary_down')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      if (url.includes('replica_ok') && validCipher) {
        return new Response(validCipher as BodyInit, { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    });

    const recovered = await downloadAndDecryptFile({
      userId,
      item: simulatedItem,
      key,
      bypassCache: true,
      googleAccessToken: 'tok_live',
    });
    expect(await sha256Hex(recovered.bytes)).toBe(hash);
  });

  it('rejects tampered ciphertext chunk stored on cloud/disk (never returns corrupted data)', async () => {
    const userId = 'u_tamper';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const payload = new TextEncoder().encode('critical financial ledger');

    const item = await encryptAndUploadFile({
      userId,
      fileName: 'ledger.txt',
      mimeType: 'text/plain',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });

    // Simulate cloud storage corruption (bit-flip in chunk 0)
    const { getChunk } = await import('../storage');
    const cipher = (await getChunk(userId, item.id, 0))!;
    const corrupted = new Uint8Array(cipher);
    corrupted[3] ^= 0xaa;
    await putChunk(userId, item.id, 0, corrupted);
    await deleteHotCache(userId, item.id);

    await expect(
      downloadAndDecryptFile({ userId, item, key, bypassCache: true })
    ).rejects.toThrow();
  });

  it('handles expired cloud token (HTTP 401) gracefully without losing local data', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Unauthorized', { status: 401 }));
    const clouds = createDefaultCloudAccounts().map((c) =>
      c.provider === 'gdrive' ? { ...c, isRealConnection: true, accessToken: 'expired' } : c
    );
    const key = await generateDataKey();
    const data = new TextEncoder().encode('offline-safe-content');

    const item = await encryptAndUploadFile({
      userId: 'u_expired_401',
      fileName: 'notes.txt',
      mimeType: 'text/plain',
      bytes: data,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
      googleAccessToken: 'expired',
    });

    const out = await downloadAndDecryptFile({
      userId: 'u_expired_401',
      item,
      key,
      bypassCache: true,
      googleAccessToken: 'expired',
    });
    expect(out.bytes).toEqual(data);
  });

  it('recovers gracefully when auth API is unreachable (no false Incorrect password or crash)', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    const created = await createAccount('Recovery User', 'rec@example.com', 'pass1234');
    expect(created.email).toBe('rec@example.com');

    const verified = await verifyAccountPassword('rec@example.com', 'pass1234');
    expect(verified?.name).toBe('Recovery User');

    const wrong = await verifyAccountPassword('rec@example.com', 'wrongpass');
    expect(wrong).toBeNull();
  });
});
