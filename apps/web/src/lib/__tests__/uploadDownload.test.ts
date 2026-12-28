import { describe, it, expect } from 'vitest';
import {
  createDefaultCloudAccounts,
  DEFAULT_CHUNK_SIZE,
  downloadAndDecryptFile,
  encryptAndUploadFile,
} from '../cloudEngine';
import { generateDataKey, sha256Hex } from '../crypto';
import { clearAllL1Cache, deleteFileChunks, getHotCache } from '../storage';
import { IntegrityError } from '../syncReliability';

function makePayload(byteLength: number, seed = 1): Uint8Array {
  const buf = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    buf[i] = (i * 37 + seed * 13 + (i >> 8)) & 255;
  }
  return buf;
}

describe('multi-chunk upload, parallel download & per-user storage isolation', () => {
  it('uploads & downloads multi-chunk file (2.3 MB) with bit-for-bit SHA-256 verification', async () => {
    const userId = 'u_upload_test';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts('alice@example.com');
    const size = Math.floor(DEFAULT_CHUNK_SIZE * 4.5); // 5 encrypted chunks
    const payload = makePayload(size, 7);
    const expectedHash = await sha256Hex(payload);

    const item = await encryptAndUploadFile({
      userId,
      fileName: 'large_video.bin',
      mimeType: 'application/octet-stream',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });

    expect(item.chunkCount).toBe(5);
    expect(item.sha256).toBe(expectedHash);

    // Cold parallel pull (bypassing cache)
    const cold = await downloadAndDecryptFile({ userId, item, key, bypassCache: true });
    expect(cold.cacheHit).toBe(false);
    expect(await sha256Hex(cold.bytes)).toBe(expectedHash);

    // Warm L1 cache hit
    const hot = await downloadAndDecryptFile({ userId, item, key, bypassCache: false });
    expect(hot.cacheHit).toBe(true);
    expect(await sha256Hex(hot.bytes)).toBe(expectedHash);

    // Deleting file removes chunks & hot cache cleanly
    await deleteFileChunks(userId, item.id, item.chunkCount);
    expect(await getHotCache(userId, item.id)).toBeNull();
    await expect(downloadAndDecryptFile({ userId, item, key, bypassCache: true })).rejects.toThrow();
  });

  it('strictly isolates IndexedDB chunks & L1 RAM cache between users even with identical fileId', async () => {
    const clouds = createDefaultCloudAccounts();
    const aliceKey = await generateDataKey();
    const bobKey = await generateDataKey();
    const sharedFileId = 'same_file_id_collision_test';
    const aliceData = makePayload(128 * 1024, 1);
    const bobData = makePayload(128 * 1024, 99);

    const aliceItem = await encryptAndUploadFile({
      userId: 'u_alice',
      id: sharedFileId,
      fileName: 'alice_private.bin',
      mimeType: 'application/octet-stream',
      bytes: aliceData,
      folderId: null,
      inSafe: false,
      key: aliceKey,
      cloudAccounts: clouds,
    });

    const bobItem = await encryptAndUploadFile({
      userId: 'u_bob',
      id: sharedFileId,
      fileName: 'bob_private.bin',
      mimeType: 'application/octet-stream',
      bytes: bobData,
      folderId: null,
      inSafe: false,
      key: bobKey,
      cloudAccounts: clouds,
    });

    clearAllL1Cache();

    // Alice strictly gets Alice's bytes; Bob strictly gets Bob's bytes
    const aOut = await downloadAndDecryptFile({ userId: 'u_alice', item: aliceItem, key: aliceKey });
    const bOut = await downloadAndDecryptFile({ userId: 'u_bob', item: bobItem, key: bobKey });
    expect(aOut.bytes).toEqual(aliceData);
    expect(bOut.bytes).toEqual(bobData);

    // Cross-user read with wrong key fails immediately
    await expect(
      downloadAndDecryptFile({ userId: 'u_alice', item: aliceItem, key: bobKey, bypassCache: true })
    ).rejects.toThrow();
  });

  it('never writes decrypted Locked Safe files into hot cache', async () => {
    const userId = 'u_safe_nocache';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const secret = new TextEncoder().encode('tax-return-secret-2026');

    const safeItem = await encryptAndUploadFile({
      userId,
      fileName: 'tax-return.txt',
      mimeType: 'text/plain',
      bytes: secret,
      folderId: null,
      inSafe: true,
      key,
      cloudAccounts: clouds,
    });

    expect(safeItem.inSafe).toBe(true);
    expect(safeItem.encryptedNameHex).toBeTruthy();
    expect(await getHotCache(userId, safeItem.id)).toBeNull();
  });

  it('verifies full-file SHA-256 integrity on download and rejects metadata hash mismatch', async () => {
    const userId = 'u_integrity_check';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const payload = makePayload(DEFAULT_CHUNK_SIZE * 2 + 123, 21);

    const item = await encryptAndUploadFile({
      userId,
      fileName: 'contract.pdf',
      mimeType: 'application/pdf',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });

    const verified = await downloadAndDecryptFile({ userId, item, key, bypassCache: true });
    expect(verified.integrityVerified).toBe(true);
    expect(verified.bytes).toEqual(payload);

    // Tamper with expected SHA-256 manifest hash (simulating metadata tampering / wrong file served)
    const tamperedManifest = { ...item, sha256: '0'.repeat(64) };
    await expect(
      downloadAndDecryptFile({ userId, item: tamperedManifest, key, bypassCache: true })
    ).rejects.toThrow(IntegrityError);
  });

  it('handles large 6 MB multi-chunk file (12 chunks) end-to-end with verified SHA-256', async () => {
    const userId = 'u_large_6mb';
    const key = await generateDataKey();
    const clouds = createDefaultCloudAccounts();
    const payload = makePayload(6 * 1024 * 1024, 55);
    const expectedHash = await sha256Hex(payload);

    const item = await encryptAndUploadFile({
      userId,
      fileName: 'archive_6mb.zip',
      mimeType: 'application/zip',
      bytes: payload,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts: clouds,
    });
    expect(item.chunkCount).toBe(12);

    const cold = await downloadAndDecryptFile({ userId, item, key, bypassCache: true });
    expect(cold.integrityVerified).toBe(true);
    expect(await sha256Hex(cold.bytes)).toBe(expectedHash);
  });
});
