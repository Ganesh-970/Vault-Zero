# Independent Security Audit Checklist

> [!CAUTION]
> **PRE-AUDIT NOTICE:** Vault-Zero has **NOT** yet completed independent third-party security testing or a formal cryptographic audit. Do **not** claim "production-grade", "military-grade", or "unbreakable" security until external auditors review and sign off on the items below.

---

## Current Verification Status

| Layer | Automated Tests | Independent External Audit |
|---|---|---|
| Client-side cryptography (`crypto.ts`) | ✅ Expanded unit tests (Vitest: roundtrips, empty/unicode, AAD, IV/tag tamper, wrong pw/recovery, 12 MB large file, storage dump) | ⏳ Pending |
| Multi-chunk upload/download, integrity & per-user storage (`cloudEngine.ts`, `storage.ts`) | ✅ Integration tested (Vitest + `fake-indexeddb`, full-file SHA-256 verification, 6 MB 12-chunk) | ⏳ Pending |
| Sync reliability (`syncReliability.ts`: backoff, interrupted resume, expired token recovery, duplicate uploads, simultaneous multi-device edits, provider outages, corrupted cache/manifest rejection) | ✅ 10 explicit automated tests passing | ⏳ Pending |
| Cloud failure, failover & tamper recovery | ✅ Failure-injection E2E tested | ⏳ Pending |
| Cloudflare Worker & D1 `owner_id` isolation (`apps/api/src/index.ts`) | ✅ Unit + live D1 smoke tested | ⏳ Pending |
| Dependency vulnerabilities (`npm audit`) | ✅ Automated in CI (`0` high/moderate) | ⏳ Pending |
| Desktop Tauri v2 shell (`apps/desktop/`) | ⚠️ Source reviewed | ⏳ Pending |
| Mobile Expo shell (`apps/mobile/`) | ⚠️ Source reviewed | ⏳ Pending |

---

## Scope for External Penetration Testers / Auditors

1. **Authentication & Session Security (`apps/api/src/index.ts`, `apps/web/src/lib/auth.ts`)**
   - Verify password hashing strength, salt uniqueness, and constant-time equality.
   - Verify session token entropy, SHA-256 storage, expiration, and revocation on logout.
   - Test credential-stuffing / brute-force exposure (add Cloudflare WAF rate limits).
   - Check CORS configuration (`Access-Control-Allow-Origin` reflection).
2. **Authorization & Multi-Tenant Isolation (`apps/api/src/index.ts`, `apps/api/schema.sql`)**
   - Attempt IDOR attacks on `/api/vault/files/:id`, `/api/vault/folders/:id`, `/api/vault/chunks/:fileId/:idx`, and `/api/vault/safe-meta`.
   - Verify `ON CONFLICT` upserts cannot overwrite another user's row if an attacker guesses a file/folder ID.
   - Verify `userDb.ts` & `storage.ts` prevent cross-account leakage on shared browsers.
3. **Cryptography & Key Management (`apps/web/src/lib/crypto.ts`)**
   - Review AES-256-GCM IV generation (no reuse risk), key length, and GCM tag verification.
   - Review non-extractable wrapping key design in `vaultzero_keystore_v1` and legacy v2 migration.
   - Review Argon2id parameters (`16 MB`, `2 iters`, `parallelism: 1`) vs target mobile/desktop hardware.
   - Review 24-word Recovery Key wordlist entropy (~192 bits vs BIP-39 2048-word standard).
4. **Browser & WebView Security (`apps/web/index.html`, `apps/desktop/tauri.conf.json`)**
   - Audit for XSS vectors in filenames, markdown/text previews, and share pages.
   - Audit `tauri.conf.json` `capabilities/default.json` remote origin permissions and CSP.
5. **Mobile Auto-Sync (`apps/mobile/src/autoSyncTask.ts`)**
   - Verify default `enabled: false` state and permission gating.
   - Verify client-side encryption completes before network transmission in native builds.

---

## Recommended Path to Independent Testing (Starting from ₹0)

1. **Public Open-Source Review (₹0):** Invite security researchers via [SECURITY.md](SECURITY.md) responsible disclosure (GitHub Security Advisories) and communities such as OWASP / r/netsec.
2. **Automated Static Analysis (₹0):** Enable GitHub CodeQL & Dependabot alerts on this repository.
3. **Paid Formal Pentest (When Sponsored):** Engage a reputable firm (e.g., Cure53, Trail of Bits, Include Security) covering both web/crypto and the Cloudflare Workers API before removing this pre-audit banner.

---

## Criteria to Exit Pre-Audit Status

Before removing the pre-audit warning or claiming independently verified zero-knowledge security, **all** of the following must be complete:

- [ ] Written report from an independent third-party reviewer/firm covering client crypto, key management, and Worker/D1 isolation.
- [ ] All Critical and High findings remediated and re-verified with regression tests in CI.
- [ ] Cloudflare WAF rate-limiting active on `/api/auth/*` endpoints.
- [ ] Public disclosure of audit scope, date, and findings summary linked from `README.md` and `SECURITY.md`.
