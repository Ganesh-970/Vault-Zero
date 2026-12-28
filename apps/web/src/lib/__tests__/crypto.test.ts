import { describe, it, expect } from 'vitest';
import {
  bufToB64,
  bufToHex,
  decryptBytes,
  decryptString,
  encryptBytes,
  encryptString,
  exportEncryptedBackup,
  exportRawKey,
  generateDataKey,
  getOrCreateStandardKey,
  hexToBuf,
  importEncryptedBackup,
  resetSafePasswordWithMasterKey,
  setupLockedSafe,
  sha256Hex,
  unlockSafeWithPassword,
  unlockSafeWithRecovery,
  unwrapKeyWithPassword,
  wrapKeyWithPassword,
} from '../crypto';

describe('crypto engine (AES-256-GCM, SHA-256, Argon2id Safe, Key Wrapping)', () => {
  it('computes exact SHA-256 digest (NIST vector)', async () => {
    const digest = await sha256Hex('abc');
    expect(digest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('encrypts and decrypts binary data with unique IVs per call', async () => {
    const key = await generateDataKey();
    const payload = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
    const enc1 = await encryptBytes(key, payload);
    const enc2 = await encryptBytes(key, payload);

    expect(enc1.ivHex).not.toBe(enc2.ivHex);
    expect(enc1.cipher).not.toEqual(payload);

    const dec = await decryptBytes(key, enc1.cipher, enc1.ivHex);
    expect(dec).toEqual(payload);
  });

  it('rejects wrong key and detects tampered ciphertext (GCM tag check)', async () => {
    const keyA = await generateDataKey();
    const keyB = await generateDataKey();
    const { cipherHex, ivHex } = await encryptString(keyA, 'top-secret-document');

    await expect(decryptString(keyB, cipherHex, ivHex)).rejects.toThrow();

    // Flip 1 bit in the ciphertext
    const tampered = hexToBuf(cipherHex);
    tampered[0] ^= 0xff;
    await expect(decryptString(keyA, bufToHex(tampered), ivHex)).rejects.toThrow();
  });

  it('stores standard-mode key wrapped with non-extractable wrapping key (never plaintext)', async () => {
    const userId = 'u_key_protect_test';
    const key1 = await getOrCreateStandardKey(userId);

    // Runtime handle must be non-extractable
    expect(key1.extractable).toBe(false);
    // Legacy plaintext localStorage entry must NOT exist
    expect(localStorage.getItem(`vz_u_${userId}_standard_key_v2`)).toBeNull();
    // Wrapped ciphertext JSON MUST exist
    const wrapped = localStorage.getItem(`vz_u_${userId}_wrapped_key_v3`);
    expect(wrapped).toBeTruthy();

    // Encrypt with first load, decrypt with second load
    const { cipherHex, ivHex } = await encryptString(key1, 'hello-vault');
    const key2 = await getOrCreateStandardKey(userId);
    expect(key2.extractable).toBe(false);
    expect(await decryptString(key2, cipherHex, ivHex)).toBe('hello-vault');
  });

  it('migrates legacy plaintext localStorage key to wrapped v3 and deletes plaintext', async () => {
    const userId = 'u_legacy_migrate';
    const legacyKey = await generateDataKey();
    const legacyRaw = await exportRawKey(legacyKey);
    localStorage.setItem(`vz_u_${userId}_standard_key_v2`, bufToB64(legacyRaw));

    const { cipherHex, ivHex } = await encryptString(legacyKey, 'legacy-photo-bytes');

    // Loading standard key migrates & deletes legacy plaintext entry
    const migrated = await getOrCreateStandardKey(userId);
    expect(migrated.extractable).toBe(false);
    expect(localStorage.getItem(`vz_u_${userId}_standard_key_v2`)).toBeNull();
    expect(localStorage.getItem(`vz_u_${userId}_wrapped_key_v3`)).toBeTruthy();
    expect(await decryptString(migrated, cipherHex, ivHex)).toBe('legacy-photo-bytes');
  });

  it('wraps and unwraps portable key with Argon2id password protection', async () => {
    const key = await generateDataKey();
    const raw = await exportRawKey(key);
    const wrapped = await wrapKeyWithPassword(raw, 'strong-pass-123');
    expect(wrapped.kdf).toBe('argon2id');

    const unwrapped = await unwrapKeyWithPassword(wrapped, 'strong-pass-123');
    expect(unwrapped).toEqual(raw);
    await expect(unwrapKeyWithPassword(wrapped, 'wrong-pass')).rejects.toThrow();
  });

  it('sets up Argon2id Locked Safe, unlocks, rejects wrong secrets, recovers via 24 words, and resets password', async () => {
    const { meta, masterKey, recoveryWords } = await setupLockedSafe('VaultPass!99');
    expect(meta.kdf).toBe('argon2id');
    expect(recoveryWords).toHaveLength(24);

    const enc = await encryptString(masterKey, 'passport-scan-content');

    // Wrong password rejected
    await expect(unlockSafeWithPassword(meta, 'wrong-password')).rejects.toThrow();

    // Right password succeeds
    const unlockedByPw = await unlockSafeWithPassword(meta, 'VaultPass!99');
    expect(await decryptString(unlockedByPw, enc.cipherHex, enc.ivHex)).toBe('passport-scan-content');

    // Short / invalid recovery phrase rejected
    await expect(unlockSafeWithRecovery(meta, 'too short phrase')).rejects.toThrow();

    // Valid 24-word recovery unlocks and allows password reset while preserving existing data
    const unlockedByRec = await unlockSafeWithRecovery(meta, recoveryWords.join(' '));
    const resetMeta = await resetSafePasswordWithMasterKey(meta, unlockedByRec, 'NewPass!2026');
    await expect(unlockSafeWithPassword(resetMeta, 'VaultPass!99')).rejects.toThrow();
    const unlockedNew = await unlockSafeWithPassword(resetMeta, 'NewPass!2026');
    expect(await decryptString(unlockedNew, enc.cipherHex, enc.ivHex)).toBe('passport-scan-content');
  });

  it('exports and imports password-protected .vzbackup snapshot', async () => {
    const sample = { files: [{ id: 'f1', name: 'doc.pdf' }], folders: [{ id: 'd1', name: 'Work' }] };
    const blob = await exportEncryptedBackup('backup-pw-42', sample);
    expect(blob).not.toContain('doc.pdf'); // Encrypted, not plaintext

    const restored = await importEncryptedBackup<typeof sample>('backup-pw-42', blob);
    expect(restored).toEqual(sample);
    await expect(importEncryptedBackup('wrong-pw', blob)).rejects.toThrow();
  });
});
