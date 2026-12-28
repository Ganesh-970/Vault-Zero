# Security Policy

> **Pre-Audit Notice:** Vault-Zero has **not** yet undergone an independent third-party security audit or penetration test. Please read our [Threat Model](THREAT_MODEL.md) and [Security Audit Checklist](SECURITY_AUDIT_CHECKLIST.md) before relying on it for critical or regulated data.

## Implemented Controls
- **Client-Side Encryption:** `AES-256-GCM` with 512 KB parallel chunking, unique 96-bit IVs, and `SHA-256` checksums.
- **Standard-Mode Key Protection:** Wrapped using a **non-extractable** (`extractable: false`) `AES-256-GCM` wrapping key stored in IndexedDB (`vaultzero_keystore_v1`) — raw keys are never stored in plaintext in `localStorage`.
- **Locked Safe Mode:** Key derivation via **Argon2id (WASM, 16 MB RAM, 2 iterations)** + 24-word Recovery Key. Both filenames and file bytes are encrypted before storage; decrypted Safe files are never written to disk cache.
- **Cloudflare Workers + D1 Isolation:** Passwords hashed with `PBKDF2-SHA256` (100k iterations, random salt, constant-time compare); session tokens stored only as `SHA-256` hashes; every `/api/vault/*` route enforces `WHERE owner_id = <session_user_id>`.
- **Zero-Knowledge Share Links:** Decryption keys remain strictly inside the URL `#fragment`.
- **Mobile Auto-Sync:** Strictly `OFF` by default until explicitly enabled by the user.

## Reporting a Vulnerability
If you discover a vulnerability, please **do not** post exploit details in a public issue.
Open a private [GitHub Security Advisory](https://github.com/Ganesh-970/Vault-Zero/security/advisories/new) so we can triage, fix, and credit your report responsibly.
