# Vault-Zero Threat Model

> **Status: Pre-Audit — Independent Security Review Required.**
> Vault-Zero has **not** yet undergone an independent third-party penetration test or cryptographic audit. Do not treat it as independently certified production-grade security for high-risk or regulated data until an external audit completes.

---

## 1. System Architecture & Trust Boundaries

1. **User Device / Browser Runtime** — runs React UI, WebCrypto (`AES-256-GCM`, `SHA-256`, `PBKDF2`), `Argon2id` (WASM), L1 RAM cache, IndexedDB (`vaultzero_db_v3`, `vaultzero_chunks_v2`, `vaultzero_keystore_v1`), and `localStorage`.
2. **Cloudflare Worker API (`apps/api/src/index.ts`) + D1 (`vaultzero-db`)** — handles account registration, login, session verification, metadata storage, and encrypted chunk persistence.
3. **External Cloud Providers (Optional BYOS)** — Google Drive (`drive.file`), OneDrive, Dropbox, Cloudflare R2, Backblaze B2.
4. **Peer-to-Peer Channel (`VaultDrop`)** — WebRTC DTLS-encrypted DataChannel using serverless SDP copy/paste signaling.

---

## 2. Assets to Protect

- **File contents** (photos, videos, documents, archives)
- **Sensitive filenames & folder names** (inside Locked Safe)
- **Encryption keys** (Standard-mode data key, Locked Safe master key, wrapping key)
- **Account credentials** (user passwords, session tokens)
- **Public share-link decryption keys** (URL `#fragment`)

---

## 3. What IS Protected (Implemented Controls)

| Threat | Mitigation Implemented |
|---|---|
| **Cross-user data access (User A reading User B's files)** | Server-side Cloudflare D1 enforces `WHERE owner_id = <session_user_id>` resolved strictly from the hashed Bearer token (`apps/api/src/index.ts`). On device, IndexedDB stores, chunk keys, L1 cache, and `localStorage` wrapping keys are strictly namespaced by `userId`. |
| **Plaintext file exposure in cloud storage or D1** | Every file is split into 512 KB chunks and encrypted client-side with `AES-256-GCM` and unique 96-bit random IVs before upload (`apps/web/src/lib/cloudEngine.ts`). |
| **Tampered or corrupted ciphertext chunks** | Authenticated `AES-256-GCM` decryption rejects any bit-flip in ciphertext, IV, auth tag, or optional AAD; mandatory full-file `SHA-256` verification rejects mismatches via `IntegrityError` on both cold and cached downloads (`apps/web/src/lib/cloudEngine.ts`). |
| **Exposed `localStorage` or IndexedDB key dump** | Standard-mode AES-256 key is wrapped with a **non-extractable** (`extractable: false`) wrapping key in IndexedDB (`vaultzero_keystore_v1`), storing only ciphertext in `localStorage`. Neither `localStorage` alone nor raw IndexedDB export yields usable key bytes. Legacy plaintext v2 keys auto-migrate and are deleted. **Locked Safe** goes further: master key requires password or 24-word recovery key (`Argon2id`). |
| **Transient cloud failures, expired tokens & sync conflicts** | `syncReliability.ts` provides exponential backoff retry with jitter, instant `TokenExpiredError` handling on HTTP `401` (marking provider `token_expired`), resumable per-user upload checkpoints, conflict detection/resolution (`keep_local` / `keep_remote` / `keep_both`), and live provider health monitoring. |
| **Server-side exposure of Locked Safe contents or names** | Locked Safe derives its master key client-side via **Argon2id (WASM, 16 MB memory, 2 iterations)** + 24-word Recovery Key. Both file bytes and filenames are encrypted before storage. Decrypted Safe files are never cached on disk, and keys are wiped from RAM on lock/inactivity. |
| **Database leak exposing user passwords or session tokens** | Worker hashes passwords with **PBKDF2-SHA256 (100,000 iterations)** + random 16-byte salt and constant-time comparison. Active session tokens are random 256-bit hex; only their `SHA-256` hash is stored in D1. |
| **SQL Injection** | 100% parameterized D1 `.prepare(...).bind(...)` queries. |
| **Mid-upload logout race leaking bytes into next user** | `activeUserIdRef` guards check the active session before mutating React state after async operations; `clearAllL1Cache()` wipes RAM on sign-out. |
| **Cloud provider single-point failure** | Optional **2-Copy Redundancy** mirrors chunks to a second distinct cloud with automatic failover during download, plus local encrypted chunk fallback. |
| **Share-link key leakage in HTTP logs** | Decryption key stays strictly inside the URL `#fragment`, which browsers do not transmit in HTTP requests. |

---

## 4. What IS NOT Protected (Known Limitations)

Be explicit with users — Vault-Zero **does not** protect against:

1. **Compromised client device or malware/keylogger:** Any attacker controlling the OS or browser can read unlocked files, capture passwords, or inspect memory.
2. **XSS / malicious browser extensions:** While the standard-mode wrapping key is non-extractable, an attacker executing arbitrary JavaScript *inside the same origin* can invoke `crypto.subtle.decrypt` using the loaded key handle while the user is signed in.
3. **Standard-mode filenames & metadata on D1:** Outside Locked Safe, file names, MIME types, sizes, timestamps, and folder structures are stored unencrypted in D1 so search/browsing work without a separate passphrase. Put sensitive metadata inside **Locked Safe**.
4. **Standard-mode cross-device recovery:** Because the standard-mode wrapping key lives inside the device's IndexedDB (`vaultzero_keystore_v1`), clearing browser storage or logging in on a brand-new device without exporting a `.vzbackup` makes previously uploaded standard-mode chunks undecryptable on that new device.
5. **Traffic analysis & file-size leakage:** Chunk counts, upload timing, and approximate file sizes are visible to the Worker, D1, and cloud providers.
6. **Forgot Locked Safe password + lost 24-word Recovery Key:** By design (zero-knowledge), Vault-Zero cannot recover Locked Safe files if both are lost.
7. **Server-side rate limiting / brute-force throttling:** The Cloudflare Worker does not yet include per-IP WAF rate limits or CAPTCHA on `/api/auth/login` (add Cloudflare WAF Rate Limiting rules before public launch).
8. **Code-signing / unsigned binary warnings:** Desktop `.exe`/`.dmg` and Android `.apk` releases are not yet code-signed due to ₹0 budget.
9. **Password KDF strength on Worker runtime:** Cloudflare Workers uses `PBKDF2-SHA256` (100k iterations) because of free-tier CPU time limits rather than memory-hard Argon2id on the server.
10. **Independent security audit:** No external penetration test or formal cryptographic review has been performed yet (see [SECURITY_AUDIT_CHECKLIST.md](SECURITY_AUDIT_CHECKLIST.md)).

---

## 5. Planned Next Security Hardening Steps

- Complete an independent third-party audit before marketing as "production-grade".
- Enable Cloudflare WAF rate-limiting rules on `/api/auth/*`.
- Add strict Content Security Policy headers on GitHub Pages / custom domain hosting.
- Add optional Argon2id-wrapped standard-mode key sync so users can safely restore standard files on a second device using only their password.
