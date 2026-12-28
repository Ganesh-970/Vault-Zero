# Security Policy

> **Pre-Audit Notice:** Vault-Zero has **not** yet undergone an independent third-party security audit or penetration test. Do **not** treat it as independently verified zero-knowledge or production-grade security until an external review completes. Please read our [Threat Model](THREAT_MODEL.md) and [Security Audit Checklist](SECURITY_AUDIT_CHECKLIST.md).

## Standard Encryption vs. Locked Safe (Key Management)

Vault-Zero provides **two separate encryption modes** with distinct trust guarantees:

| Property | Standard Mode (`AES-256-GCM`) | Locked Safe (`Argon2id` + 24-Word Key) |
| :--- | :--- | :--- |
| **Purpose** | Everyday fast browsing, thumbnails & previews | High-sensitivity documents (IDs, contracts, backups) |
| **Key Storage** | Data key wrapped with a **non-extractable** (`extractable: false`) `AES-256-GCM` wrapping key in IndexedDB (`vaultzero_keystore_v1`); wrapped ciphertext saved in `localStorage` | Master key is **never stored unwrapped** — derived on demand from your Safe Password or 24-word Recovery Key via **Argon2id (WASM, 16 MB RAM, 2 iters)** |
| **Exposed `localStorage` Alone** | Cannot recover key (only 48-byte wrapped AES-GCM ciphertext) | Cannot recover key or decrypt files |
| **Exposed IndexedDB Alone** | Cannot export raw key bytes (`extractable: false`) | Cannot recover key or decrypt files |
| **Filenames & Metadata** | Stored unencrypted in index so search/filtering work | **Encrypted client-side** before storage |
| **Hot Cache on Disk** | Yes (encrypted chunks + optional local hot cache) | **Never** written to hot cache; key wiped from RAM on lock |
| **Recovery if Forgotten** | Automatic on same device; export `.vzbackup` for new devices | Only via your **24-word Recovery Key** (no server reset) |

> **Important Residual Risk (XSS / Full Origin Compromise):** If an attacker executes arbitrary JavaScript inside the exact same browser origin while a user is signed in, they can invoke `crypto.subtle.decrypt` using the active runtime key handle even though raw key bytes are non-extractable. Locked Safe reduces this window by wiping its key from RAM on lock/inactivity and refusing disk caching.

### Why Argon2id `16 MB / 2 iters` (and Trade-offs)
We benchmarked stronger Argon2id profiles in [BENCHMARKS.md](BENCHMARKS.md) (`16 MB/2`: **33.2 ms**, `32 MB/2`: **68.0 ms**, `64 MB/2`: **126.0 ms**, `64 MB/3`: **180.3 ms** on Ryzen 7). `16 MB / 2 iters` was chosen as the default so unlocks stay responsive and avoid WASM memory kills in mobile Safari/Android WebViews. For desktop-only high-value threats, a stronger profile (`64 MB / 3 iters`) increases brute-force cost by ~5.4× and is tracked as an opt-in future hardening upgrade.

### Independent Security Audit Milestone
Vault-Zero **will not** remove the Pre-Audit notice until an independent third-party security researcher or firm reviews the items in [SECURITY_AUDIT_CHECKLIST.md](SECURITY_AUDIT_CHECKLIST.md) — covering auth/sessions, multi-tenant D1 authorization, key management, crypto parameters, and WebView/XSS hardening.

## Additional Implemented Controls
- **File Integrity Verification:** Every uploaded file records a `SHA-256` checksum; every download (cold and cached) verifies the reconstructed full-file `SHA-256` digest and rejects mismatches via `IntegrityError` (`cloudEngine.ts`).
- **Authenticated Chunk Encryption:** `AES-256-GCM` with 512 KB parallel chunking, unique 96-bit random IVs, optional AAD binding, and GCM authentication tag verification.
- **Multi-Cloud Sync Reliability (`syncReliability.ts`):** Automatic retry with exponential backoff + jitter, `TokenExpiredError` (HTTP `401`) detection, resumable per-user IndexedDB upload checkpoints, conflict detection & resolution (`keep_local`, `keep_remote`, `keep_both`), and live provider health monitoring.
- **Cloudflare Workers + D1 Isolation:** Passwords hashed with `PBKDF2-SHA256` (100k iterations, random salt, constant-time compare); session tokens stored only as `SHA-256` hashes; every `/api/vault/*` route enforces `WHERE owner_id = <session_user_id>`.
- **Zero-Knowledge Share Links:** Decryption keys remain strictly inside the URL `#fragment`.
- **Mobile Auto-Sync:** Strictly `OFF` by default until explicitly enabled by the user.

## Reporting a Vulnerability
If you discover a vulnerability, please **do not** post exploit details in a public issue.
Open a private [GitHub Security Advisory](https://github.com/Ganesh-970/Vault-Zero/security/advisories/new) so we can triage, fix, and credit your report responsibly.
