# Security Policy

VaultZero takes encryption and user privacy seriously.

## Cryptographic Design
- **Standard Mode:** Client-side `AES-256-GCM` encryption with 512 KB parallel chunking and `SHA-256` integrity checksums.
- **Locked Safe Mode:** Zero-knowledge encryption derived from your Vault Password and 24-word Recovery Key via **Argon2id (WASM)** (with backwards-compatible PBKDF2 fallback). Plaintext keys and filenames never leave your device.
- **Zero-Knowledge Share Links:** Decryption keys remain strictly inside the URL `#fragment`, which browsers never transmit to servers.
- **Mobile Auto-Sync:** Strictly `OFF` by default until explicitly enabled by the user.

## Reporting a Vulnerability
If you discover a security issue, please **do not** open a public issue with exploit details.
Instead, open a private [GitHub Security Advisory](https://github.com/Ganesh-970/Vault-Zero/security/advisories/new) so we can triage and patch it quickly.
