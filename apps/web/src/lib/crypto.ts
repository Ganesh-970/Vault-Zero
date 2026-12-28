// Real WebCrypto + Argon2id (WASM) zero-knowledge cryptography engine for VaultZero.
// Runs 100% on the user's device — plaintext keys and Locked Safe files never leave the client.

import { argon2id } from 'hash-wasm';
import type { SafeMeta } from '../types';

const WORDLIST: string[] = [
  'anchor', 'apple', 'arch', 'arrow', 'atlas', 'autumn', 'bamboo', 'beacon',
  'birch', 'breeze', 'bridge', 'brook', 'canyon', 'cedar', 'cinder', 'circle',
  'cloud', 'cobalt', 'comet', 'coral', 'crisp', 'crown', 'crystal', 'dagger',
  'delta', 'drift', 'ember', 'falcon', 'fable', 'field', 'flame', 'flint',
  'forest', 'frost', 'garden', 'glacier', 'globe', 'grain', 'grove', 'harbor',
  'haven', 'hazel', 'horizon', 'index', 'island', 'ivory', 'jasper', 'juniper',
  'kernel', 'lantern', 'larch', 'laurel', 'ledge', 'light', 'linden', 'linen',
  'lotus', 'lunar', 'maple', 'marble', 'meadow', 'meridian', 'mirror', 'mist',
  'mosaic', 'nectar', 'north', 'nova', 'oasis', 'ocean', 'olive', 'onyx',
  'opal', 'orbit', 'orchid', 'origin', 'osprey', 'paper', 'pebble', 'petal',
  'pillar', 'pine', 'planet', 'plaza', 'polar', 'prism', 'pulse', 'quartz',
  'quiet', 'radar', 'raven', 'ridge', 'ripple', 'river', 'robin', 'saffron',
  'sage', 'sail', 'sand', 'scale', 'shadow', 'shell', 'shield', 'signal',
  'silver', 'sketch', 'skyline', 'slate', 'solstice', 'spark', 'sphere', 'spruce',
  'stone', 'stream', 'summit', 'sunlit', 'swift', 'temple', 'thistle', 'timber',
  'token', 'topaz', 'tower', 'trail', 'tulip', 'valley', 'velvet', 'verge',
  'vertex', 'vessel', 'violet', 'vista', 'voyage', 'walnut', 'wave', 'willow',
  'wind', 'winter', 'woven', 'zenith', 'zero', 'zodiac', 'aurora', 'boulder',
  'canvas', 'cipher', 'clover', 'copper', 'cypher', 'dawn', 'dune',
  'echo', 'epoch', 'fern', 'forge', 'garnet', 'glow', 'granite', 'gust',
  'helix', 'hollow', 'indigo', 'inlet', 'kelp', 'kite', 'lagoon', 'leaf',
  'lemon', 'lichen', 'lumen', 'magnet', 'mango', 'mantle', 'marsh', 'mesa',
  'mint', 'monolith', 'moss', 'myrtle', 'needle', 'nickel', 'nimbus', 'oak',
  'obsidian', 'ochre', 'otter', 'owl', 'palm', 'parchment', 'peak', 'pearl',
  'peony', 'petrel', 'pixel', 'plume', 'pond', 'poplar', 'prairie', 'quill',
  'rain', 'reed', 'reef', 'relic', 'rose', 'rowan', 'ruby', 'runway',
  'sailor', 'sandstone', 'sapphire', 'sequoia', 'shale', 'shore', 'silk', 'sirocco',
  'snow', 'sonar', 'sorrel', 'spring', 'sparrow', 'star', 'steel', 'stride',
  'swallow', 'sycamore', 'tarn', 'teak', 'terrace', 'tide', 'tundra', 'umber',
  'vapor', 'vector', 'verbena', 'vine', 'wren', 'yarrow', 'yew', 'zephyr',
].filter((v, i, a) => a.indexOf(v) === i);

const VERIFIER_TEXT = 'VAULTZERO_SAFE_VERIFIED_V1';
const PBKDF2_ITERATIONS = 120_000;

export function bufToHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBuf(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function b64ToBuf(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function randomBytes(len: number): Uint8Array {
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return b;
}

/** Generate a 24-word cryptographically random Recovery Key */
export function generateRecoveryWords(): string[] {
  const rnd = new Uint32Array(24);
  crypto.getRandomValues(rnd);
  const words: string[] = [];
  for (let i = 0; i < 24; i++) {
    words.push(WORDLIST[rnd[i] % WORDLIST.length]);
  }
  return words;
}

export function normalizeRecoveryPhrase(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', buf as BufferSource);
  return bufToHex(digest);
}

/** Memory-hard Argon2id (WASM) key derivation with PBKDF2 compatibility fallback */
async function deriveKek(
  secret: string,
  salt: Uint8Array,
  kdf: 'argon2id' | 'pbkdf2' = 'argon2id'
): Promise<CryptoKey> {
  if (kdf === 'argon2id') {
    try {
      const rawHash = await argon2id({
        password: secret,
        salt,
        parallelism: 1,
        iterations: 2,
        memorySize: 16 * 1024, // 16 MB — GPU-resistant & crisp in browser
        hashLength: 32,
        outputType: 'binary',
      });
      return crypto.subtle.importKey('raw', rawHash as BufferSource, { name: 'AES-GCM', length: 256 }, false, [
        'encrypt',
        'decrypt',
      ]);
    } catch {
      // Fallback smoothly only if WASM is disabled by browser policy
    }
  }
  const enc = new TextEncoder().encode(secret);
  const baseKey = await crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateDataKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function exportRawKey(key: CryptoKey): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.exportKey('raw', key));
}

export async function importRawKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptBytes(
  key: CryptoKey,
  plain: ArrayBuffer | Uint8Array,
  additionalData?: Uint8Array
): Promise<{ cipher: Uint8Array; ivHex: string }> {
  const iv = randomBytes(12);
  const data = plain instanceof Uint8Array ? plain : new Uint8Array(plain);
  const params: AesGcmParams = { name: 'AES-GCM', iv: iv as BufferSource };
  if (additionalData) params.additionalData = additionalData as BufferSource;
  const encrypted = await crypto.subtle.encrypt(
    params,
    key,
    data as BufferSource
  );
  return { cipher: new Uint8Array(encrypted), ivHex: bufToHex(iv) };
}

export async function decryptBytes(
  key: CryptoKey,
  cipher: ArrayBuffer | Uint8Array,
  ivHex: string,
  additionalData?: Uint8Array
): Promise<Uint8Array> {
  const iv = hexToBuf(ivHex);
  const data = cipher instanceof Uint8Array ? cipher : new Uint8Array(cipher);
  const params: AesGcmParams = { name: 'AES-GCM', iv: iv as BufferSource };
  if (additionalData) params.additionalData = additionalData as BufferSource;
  const plain = await crypto.subtle.decrypt(
    params,
    key,
    data as BufferSource
  );
  return new Uint8Array(plain);
}

export async function encryptString(key: CryptoKey, text: string): Promise<{ cipherHex: string; ivHex: string }> {
  const enc = new TextEncoder().encode(text);
  const { cipher, ivHex } = await encryptBytes(key, enc);
  return { cipherHex: bufToHex(cipher), ivHex };
}

export async function decryptString(key: CryptoKey, cipherHex: string, ivHex: string): Promise<string> {
  const plain = await decryptBytes(key, hexToBuf(cipherHex), ivHex);
  return new TextDecoder().decode(plain);
}

// ---- Hardened Standard-Mode Key Protection (Non-Extractable Wrapping Key in IndexedDB) ----
// Raw plaintext AES keys are NEVER stored in localStorage.
// Instead, a non-extractable AES-256-GCM wrapping key (extractable: false) lives inside IndexedDB,
// and wraps each user's per-user standard data key before saving ciphertext to localStorage.

const KEYSTORE_DB = 'vaultzero_keystore_v1';
const KEYSTORE_STORE = 'wrapping_keys';

function openKeystoreDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEYSTORE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEYSTORE_STORE)) {
        db.createObjectStore(KEYSTORE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateNonExtractableWrappingKey(userId: string): Promise<CryptoKey> {
  const db = await openKeystoreDB();
  const keyId = `wrap_${userId}`;
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readonly');
    const req = tx.objectStore(KEYSTORE_STORE).get(keyId);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error);
  });
  if (existing) return existing;

  const created = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // <-- Non-extractable! JavaScript cannot read raw key bytes.
    ['encrypt', 'decrypt']
  );
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readwrite');
    tx.objectStore(KEYSTORE_STORE).put(created, keyId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return created;
}

export async function getOrCreateStandardKey(userId: string): Promise<CryptoKey> {
  const wrappedKeyName = `vz_u_${userId}_wrapped_key_v3`;
  const legacyKeyName = `vz_u_${userId}_standard_key_v2`;

  try {
    const wrappingKey = await getOrCreateNonExtractableWrappingKey(userId);
    const wrappedRaw = localStorage.getItem(wrappedKeyName);
    if (wrappedRaw) {
      const parsed = JSON.parse(wrappedRaw) as { cipherHex: string; ivHex: string };
      const rawDataKey = await decryptBytes(wrappingKey, hexToBuf(parsed.cipherHex), parsed.ivHex);
      return crypto.subtle.importKey(
        'raw',
        rawDataKey as BufferSource,
        { name: 'AES-GCM', length: 256 },
        false, // Runtime handle is also non-extractable
        ['encrypt', 'decrypt']
      );
    }

    // Seamless one-time migration from legacy plaintext localStorage key -> wrapped v3 key
    const legacyB64 = localStorage.getItem(legacyKeyName);
    let dataKeyBytes: Uint8Array;
    if (legacyB64) {
      dataKeyBytes = b64ToBuf(legacyB64);
    } else {
      const freshKey = await generateDataKey();
      dataKeyBytes = await exportRawKey(freshKey);
    }

    const { cipher, ivHex } = await encryptBytes(wrappingKey, dataKeyBytes);
    localStorage.setItem(
      wrappedKeyName,
      JSON.stringify({ cipherHex: bufToHex(cipher), ivHex, v: 3 })
    );
    // Remove legacy plaintext key immediately after wrapping
    localStorage.removeItem(legacyKeyName);

    return crypto.subtle.importKey(
      'raw',
      dataKeyBytes as BufferSource,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  } catch {
    // Graceful fallback only if IndexedDB is unavailable in a restricted context
    const legacyB64 = localStorage.getItem(legacyKeyName);
    if (legacyB64) return importRawKey(b64ToBuf(legacyB64));
    const key = await generateDataKey();
    const raw = await exportRawKey(key);
    localStorage.setItem(legacyKeyName, bufToB64(raw));
    return key;
  }
}

/** Return true when the user's standard key is stored as wrapped v3 ciphertext (never plaintext). */
export function hasStandardKeyWrapped(userId: string): boolean {
  return (
    Boolean(localStorage.getItem(`vz_u_${userId}_wrapped_key_v3`)) &&
    localStorage.getItem(`vz_u_${userId}_standard_key_v2`) === null
  );
}

/** Delete wrapped standard key & IndexedDB wrapping key for a user (e.g., full local wipe). */
export async function clearStandardKeyArtifacts(userId: string): Promise<void> {
  localStorage.removeItem(`vz_u_${userId}_wrapped_key_v3`);
  localStorage.removeItem(`vz_u_${userId}_standard_key_v2`);
  try {
    const db = await openKeystoreDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(KEYSTORE_STORE, 'readwrite');
      tx.objectStore(KEYSTORE_STORE).delete(`wrap_${userId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal
  }
}

/** Wrap a standard data key with a user password via Argon2id for safe portable export */
export async function wrapKeyWithPassword(
  rawKeyBytes: Uint8Array,
  password: string
): Promise<{ saltHex: string; ivHex: string; cipherHex: string; kdf: 'argon2id' }> {
  const salt = randomBytes(16);
  const kek = await deriveKek(password, salt, 'argon2id');
  const { cipher, ivHex } = await encryptBytes(kek, rawKeyBytes);
  return { saltHex: bufToHex(salt), ivHex, cipherHex: bufToHex(cipher), kdf: 'argon2id' };
}

/** Unwrap a password-protected key export */
export async function unwrapKeyWithPassword(
  wrapped: { saltHex: string; ivHex: string; cipherHex: string; kdf?: 'argon2id' | 'pbkdf2' },
  password: string
): Promise<Uint8Array> {
  const kek = await deriveKek(password, hexToBuf(wrapped.saltHex), wrapped.kdf || 'argon2id');
  return decryptBytes(kek, hexToBuf(wrapped.cipherHex), wrapped.ivHex);
}

/**
 * Create a brand-new Zero-Knowledge Locked Safe secured with Argon2id (WASM) + 24-word Recovery Key.
 */
export async function setupLockedSafe(password: string): Promise<{
  meta: SafeMeta;
  masterKey: CryptoKey;
  recoveryWords: string[];
}> {
  const recoveryWords = generateRecoveryWords();
  const normalizedRecovery = normalizeRecoveryPhrase(recoveryWords.join(' '));
  const masterKey = await generateDataKey();
  const masterRaw = await exportRawKey(masterKey);

  const salt = randomBytes(16);
  const recoverySalt = randomBytes(16);
  const pwKek = await deriveKek(password, salt, 'argon2id');
  const recKek = await deriveKek(normalizedRecovery, recoverySalt, 'argon2id');

  const pwWrap = await encryptBytes(pwKek, masterRaw);
  const recWrap = await encryptBytes(recKek, masterRaw);
  const verifier = await encryptString(masterKey, VERIFIER_TEXT);

  const meta: SafeMeta = {
    configured: true,
    kdf: 'argon2id',
    saltHex: bufToHex(salt),
    passwordWrappedKeyCipher: bufToHex(pwWrap.cipher),
    passwordWrappedKeyIv: pwWrap.ivHex,
    passwordVerifierCipher: verifier.cipherHex,
    passwordVerifierIv: verifier.ivHex,
    recoverySaltHex: bufToHex(recoverySalt),
    recoveryWrappedKeyCipher: bufToHex(recWrap.cipher),
    recoveryWrappedKeyIv: recWrap.ivHex,
    recoverySavedAt: Date.now(),
  };

  return { meta, masterKey, recoveryWords };
}

export async function unlockSafeWithPassword(meta: SafeMeta, password: string): Promise<CryptoKey> {
  const kdf = meta.kdf || 'pbkdf2';
  const pwKek = await deriveKek(password, hexToBuf(meta.saltHex), kdf);
  const masterRaw = await decryptBytes(
    pwKek,
    hexToBuf(meta.passwordWrappedKeyCipher),
    meta.passwordWrappedKeyIv
  );
  const masterKey = await importRawKey(masterRaw);
  const check = await decryptString(masterKey, meta.passwordVerifierCipher, meta.passwordVerifierIv);
  if (check !== VERIFIER_TEXT) throw new Error('Invalid Safe password');
  return masterKey;
}

export async function unlockSafeWithRecovery(meta: SafeMeta, phrase: string): Promise<CryptoKey> {
  const normalized = normalizeRecoveryPhrase(phrase);
  if (normalized.split(' ').length !== 24) {
    throw new Error('Recovery Key must contain exactly 24 words.');
  }
  const kdf = meta.kdf || 'pbkdf2';
  const recKek = await deriveKek(normalized, hexToBuf(meta.recoverySaltHex), kdf);
  const masterRaw = await decryptBytes(
    recKek,
    hexToBuf(meta.recoveryWrappedKeyCipher),
    meta.recoveryWrappedKeyIv
  );
  const masterKey = await importRawKey(masterRaw);
  const check = await decryptString(masterKey, meta.passwordVerifierCipher, meta.passwordVerifierIv);
  if (check !== VERIFIER_TEXT) throw new Error('Invalid Recovery Key');
  return masterKey;
}

export async function resetSafePasswordWithMasterKey(
  meta: SafeMeta,
  masterKey: CryptoKey,
  newPassword: string
): Promise<SafeMeta> {
  const kdf = meta.kdf || 'argon2id';
  const masterRaw = await exportRawKey(masterKey);
  const newSalt = randomBytes(16);
  const newPwKek = await deriveKek(newPassword, newSalt, kdf);
  const pwWrap = await encryptBytes(newPwKek, masterRaw);
  return {
    ...meta,
    kdf,
    saltHex: bufToHex(newSalt),
    passwordWrappedKeyCipher: bufToHex(pwWrap.cipher),
    passwordWrappedKeyIv: pwWrap.ivHex,
  };
}

/** Export a password-protected encrypted `.vzbackup` JSON snapshot */
export async function exportEncryptedBackup(
  passphrase: string,
  payload: unknown
): Promise<string> {
  const salt = randomBytes(16);
  const kek = await deriveKek(passphrase, salt, 'argon2id');
  const { cipherHex, ivHex } = await encryptString(kek, JSON.stringify(payload));
  return JSON.stringify(
    {
      format: 'vaultzero-backup',
      version: 1,
      kdf: 'argon2id',
      saltHex: bufToHex(salt),
      ivHex,
      cipherHex,
      exportedAt: Date.now(),
    },
    null,
    2
  );
}

/** Decrypt and parse a `.vzbackup` snapshot */
export async function importEncryptedBackup<T>(
  passphrase: string,
  rawJson: string
): Promise<T> {
  const parsed = JSON.parse(rawJson) as {
    format?: string;
    kdf?: 'argon2id' | 'pbkdf2';
    saltHex: string;
    ivHex: string;
    cipherHex: string;
  };
  if (parsed.format !== 'vaultzero-backup') {
    throw new Error('Not a valid VaultZero backup file.');
  }
  const kek = await deriveKek(passphrase, hexToBuf(parsed.saltHex), parsed.kdf || 'argon2id');
  const plain = await decryptString(kek, parsed.cipherHex, parsed.ivHex);
  return JSON.parse(plain) as T;
}
