# Vault-Zero Cloudflare Workers + D1 API (₹0 Forever · Never Sleeps)

Provides **real server-side multi-user accounts and strict `owner_id` database isolation** for unlimited users — **NO credit card needed for Workers + D1, and NEVER pauses after 7 days of inactivity!**

## 3-Minute Deploy (₹0)

```bash
cd apps/api
npm install
npx wrangler login
npx wrangler d1 create vaultzero-db
```

1. Copy the returned `database_id` into `wrangler.toml`.
2. Initialize the database tables:
   ```bash
   npm run db:init:remote
   ```
3. Deploy live globally:
   ```bash
   npm run deploy
   ```
4. Copy the live URL (e.g. `https://vaultzero-api.<you>.workers.dev`) and set it as GitHub Actions secret/var `VITE_API_URL` (or in `apps/web/.env`).

## Strict Security Guarantee
- Passwords hashed with **PBKDF2-SHA256 (100,000 iterations)** + random salt + constant-time comparison.
- Session tokens are random 256-bit hex; only their **SHA-256 hash** is stored in D1.
- Every `/api/vault/*` query strictly enforces **`WHERE owner_id = <authenticated_session_user_id>`** — no user can ever read, modify, or delete another user's files, folders, chunks, or Safe.
