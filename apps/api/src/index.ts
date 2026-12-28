// Vault-Zero Cloudflare Workers + D1 Multi-User API
// - ₹0 Free Tier (100k req/day + 5 GB D1 SQLite) · NEVER sleeps after 7 days!
// - Unlimited users with 100% server-enforced isolation:
//   Every protected route resolves owner_id EXCLUSIVELY from the hashed session token in D1.
//   NO user can ever read, list, modify, or delete another user's files, folders, chunks, or Safe.

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS?: string;
}

interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatar_initials: string;
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PBKDF2_ITERS = 100_000;

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') || '*';
  const allowed = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin =
    allowed.length === 0 || allowed.includes(origin) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(req: Request, env: Env, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req, env) },
  });
}

function bufToHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function hexToBuf(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bufToHex(digest);
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBuf(saltHex), iterations: PBKDF2_ITERS, hash: 'SHA-256' },
    baseKey,
    256
  );
  return bufToHex(bits);
}

function makeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VZ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

async function issueSession(env: Env, userId: string): Promise<string> {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  const token = bufToHex(raw);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  )
    .bind(tokenHash, userId, now + SESSION_TTL_MS, now)
    .run();
  return token;
}

/** Strict auth verifier — returns ONLY the authenticated user's row or null */
async function requireAuth(req: Request, env: Env): Promise<AuthUser | null> {
  const auth = req.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (token.length < 32) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.avatar_initials, s.expires_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first<AuthUser & { expires_at: number }>();
  if (!row || row.expires_at < Date.now()) return null;
  return { id: row.id, email: row.email, name: row.name, avatar_initials: row.avatar_initials };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(req, env) });
    }

    const url = new URL(req.url);
    const path = url.pathname;

    try {
      // Health check
      if (path === '/api/health') {
        return json(req, env, { ok: true, service: 'vaultzero-api', engine: 'cloudflare-d1' });
      }

      // ---- AUTH ROUTES ----
      if (path === '/api/auth/register' && req.method === 'POST') {
        const body = (await req.json()) as { name?: string; email?: string; password?: string };
        const name = (body.name || '').trim();
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';
        if (name.length < 2) return json(req, env, { error: 'Full name is required.' }, 400);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(req, env, { error: 'Valid email is required.' }, 400);
        if (password.length < 6) return json(req, env, { error: 'Password must be at least 6 characters.' }, 400);

        const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (exists) return json(req, env, { error: 'An account with this email already exists.' }, 409);

        const id = `u_${crypto.randomUUID().replace(/-/g, '')}`;
        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const saltHex = bufToHex(saltBytes);
        const hashHex = await hashPassword(password, saltHex);
        const initials = makeInitials(name);

        await env.DB.prepare(
          'INSERT INTO users (id, email, name, avatar_initials, password_salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(id, email, name, initials, saltHex, hashHex, Date.now())
          .run();

        const token = await issueSession(env, id);
        return json(req, env, {
          token,
          user: { id, email, name, avatarInitials: initials, mode: 'cloud_d1', signedInAt: Date.now() },
        }, 201);
      }

      if (path === '/api/auth/login' && req.method === 'POST') {
        const body = (await req.json()) as { email?: string; password?: string };
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';
        const row = await env.DB.prepare(
          'SELECT id, email, name, avatar_initials, password_salt, password_hash FROM users WHERE email = ?'
        )
          .bind(email)
          .first<AuthUser & { password_salt: string; password_hash: string }>();

        if (!row) return json(req, env, { error: 'No account found for this email yet.' }, 404);
        const candidate = await hashPassword(password, row.password_salt);
        if (!timingSafeEqualHex(candidate, row.password_hash)) {
          return json(req, env, { error: 'Incorrect password.' }, 401);
        }

        const token = await issueSession(env, row.id);
        return json(req, env, {
          token,
          user: {
            id: row.id,
            email: row.email,
            name: row.name,
            avatarInitials: row.avatar_initials,
            mode: 'cloud_d1',
            signedInAt: Date.now(),
          },
        });
      }

      if (path === '/api/auth/logout' && req.method === 'POST') {
        const auth = req.headers.get('Authorization') || '';
        if (auth.startsWith('Bearer ')) {
          const tokenHash = await sha256Hex(auth.slice(7).trim());
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
        }
        return json(req, env, { ok: true });
      }

      // ---- ALL VAULT ROUTES REQUIRE VERIFIED SESSION (STRICT owner_id ISOLATION) ----
      const me = await requireAuth(req, env);
      if (!me) return json(req, env, { error: 'Unauthorized' }, 401);

      if (path === '/api/auth/me' && req.method === 'GET') {
        return json(req, env, {
          user: { id: me.id, email: me.email, name: me.name, avatarInitials: me.avatar_initials, mode: 'cloud_d1' },
        });
      }

      if (path === '/api/vault/snapshot' && req.method === 'GET') {
        const [foldersRes, filesRes, safeRes] = await Promise.all([
          env.DB.prepare('SELECT * FROM folders WHERE owner_id = ? ORDER BY created_at DESC').bind(me.id).all(),
          env.DB.prepare('SELECT * FROM files WHERE owner_id = ? ORDER BY updated_at DESC').bind(me.id).all(),
          env.DB.prepare('SELECT meta_json FROM safe_meta WHERE owner_id = ?').bind(me.id).first<{ meta_json: string }>(),
        ]);
        return json(req, env, {
          folders: (foldersRes.results || []).map((r: Record<string, unknown>) => ({
            id: r.id,
            name: r.name,
            parentId: r.parent_id,
            inSafe: Boolean(r.in_safe),
            createdAt: r.created_at,
          })),
          files: (filesRes.results || []).map((r: Record<string, unknown>) => ({
            id: r.id,
            name: r.name,
            encryptedNameHex: r.encrypted_name_hex,
            encryptedNameIv: r.encrypted_name_iv,
            folderId: r.folder_id,
            mimeType: r.mime_type,
            category: r.category,
            sizeBytes: r.size_bytes,
            sha256: r.sha256,
            inSafe: Boolean(r.in_safe),
            starred: Boolean(r.starred),
            trashed: Boolean(r.trashed),
            trashedAt: r.trashed_at,
            chunkCount: r.chunk_count,
            chunks: JSON.parse(String(r.chunks_json || '[]')),
            thumbnailDataUrl: r.thumbnail_data_url,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
          safeMeta: safeRes ? JSON.parse(safeRes.meta_json) : null,
        });
      }

      if (path === '/api/vault/folders' && req.method === 'PUT') {
        const f = (await req.json()) as { id: string; name: string; parentId?: string | null; inSafe?: boolean; createdAt?: number };
        await env.DB.prepare(
          `INSERT INTO folders (id, owner_id, name, parent_id, in_safe, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, parent_id = excluded.parent_id
           WHERE folders.owner_id = excluded.owner_id`
        )
          .bind(f.id, me.id, f.name, f.parentId || null, f.inSafe ? 1 : 0, f.createdAt || Date.now())
          .run();
        return json(req, env, { ok: true });
      }

      const folderDel = path.match(/^\/api\/vault\/folders\/([^/]+)$/);
      if (folderDel && req.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM folders WHERE id = ? AND owner_id = ?')
          .bind(decodeURIComponent(folderDel[1]), me.id)
          .run();
        return json(req, env, { ok: true });
      }

      if (path === '/api/vault/files' && req.method === 'PUT') {
        const f = (await req.json()) as Record<string, unknown>;
        await env.DB.prepare(
          `INSERT INTO files (
             id, owner_id, name, encrypted_name_hex, encrypted_name_iv, folder_id,
             mime_type, category, size_bytes, sha256, in_safe, starred, trashed,
             trashed_at, chunk_count, chunks_json, thumbnail_data_url, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name, folder_id = excluded.folder_id, starred = excluded.starred,
             trashed = excluded.trashed, trashed_at = excluded.trashed_at, updated_at = excluded.updated_at
           WHERE files.owner_id = excluded.owner_id`
        )
          .bind(
            String(f.id), me.id, String(f.name), f.encryptedNameHex || null, f.encryptedNameIv || null,
            f.folderId || null, String(f.mimeType || 'application/octet-stream'), String(f.category || 'other'),
            Number(f.sizeBytes || 0), String(f.sha256 || ''), f.inSafe ? 1 : 0, f.starred ? 1 : 0,
            f.trashed ? 1 : 0, f.trashedAt || null, Number(f.chunkCount || 1),
            JSON.stringify(f.chunks || []), f.thumbnailDataUrl || null,
            Number(f.createdAt || Date.now()), Date.now()
          )
          .run();
        return json(req, env, { ok: true });
      }

      const fileDel = path.match(/^\/api\/vault\/files\/([^/]+)$/);
      if (fileDel && req.method === 'DELETE') {
        const fileId = decodeURIComponent(fileDel[1]);
        await env.DB.batch([
          env.DB.prepare('DELETE FROM file_chunks WHERE file_id = ? AND owner_id = ?').bind(fileId, me.id),
          env.DB.prepare('DELETE FROM files WHERE id = ? AND owner_id = ?').bind(fileId, me.id),
        ]);
        return json(req, env, { ok: true });
      }

      if (path === '/api/vault/safe-meta' && req.method === 'PUT') {
        const body = await req.json();
        await env.DB.prepare(
          `INSERT INTO safe_meta (owner_id, meta_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(owner_id) DO UPDATE SET meta_json = excluded.meta_json, updated_at = excluded.updated_at`
        )
          .bind(me.id, JSON.stringify(body), Date.now())
          .run();
        return json(req, env, { ok: true });
      }

      // Encrypted chunk upload/download strictly isolated by (owner_id, file_id, chunk_index)
      const chunkMatch = path.match(/^\/api\/vault\/chunks\/([^/]+)\/(\d+)$/);
      if (chunkMatch) {
        const fileId = decodeURIComponent(chunkMatch[1]);
        const idx = Number(chunkMatch[2]);
        if (req.method === 'PUT') {
          const cipherBytes = new Uint8Array(await req.arrayBuffer());
          await env.DB.prepare(
            `INSERT INTO file_chunks (owner_id, file_id, chunk_index, cipher_data, created_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(owner_id, file_id, chunk_index) DO UPDATE SET cipher_data = excluded.cipher_data`
          )
            .bind(me.id, fileId, idx, cipherBytes, Date.now())
            .run();
          return json(req, env, { ok: true });
        }
        if (req.method === 'GET') {
          const row = await env.DB.prepare(
            'SELECT cipher_data FROM file_chunks WHERE owner_id = ? AND file_id = ? AND chunk_index = ?'
          )
            .bind(me.id, fileId, idx)
            .first<{ cipher_data: ArrayBuffer | number[] }>();
          if (!row) return json(req, env, { error: 'Not found' }, 404);
          const bytes = row.cipher_data instanceof ArrayBuffer ? new Uint8Array(row.cipher_data) : new Uint8Array(row.cipher_data);
          return new Response(bytes, {
            status: 200,
            headers: { 'Content-Type': 'application/octet-stream', ...corsHeaders(req, env) },
          });
        }
      }

      return json(req, env, { error: 'Not found' }, 404);
    } catch (err) {
      return json(req, env, { error: err instanceof Error ? err.message : 'Server error' }, 500);
    }
  },
};
