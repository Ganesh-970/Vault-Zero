import { describe, it, expect } from 'vitest';
import worker from '../../../../api/src/index';

// Lightweight faithful in-memory D1 mock to verify real SQL/auth isolation inside Worker handlers
function createMockD1() {
  const users = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, Record<string, unknown>>();
  const folders = new Map<string, Record<string, unknown>>();
  const files = new Map<string, Record<string, unknown>>();
  const chunks = new Map<string, Record<string, unknown>>();
  const safeMeta = new Map<string, Record<string, unknown>>();

  const makeStmt = (sql: string, args: unknown[] = []) => ({
    bind: (...next: unknown[]) => makeStmt(sql, next),
    async first<T>() {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s.includes('SELECT id FROM users WHERE email = ?')) {
        for (const u of users.values()) if (u.email === args[0]) return { id: u.id } as T;
        return null;
      }
      if (s.includes('FROM users WHERE email = ?')) {
        for (const u of users.values()) if (u.email === args[0]) return u as T;
        return null;
      }
      if (s.includes('FROM sessions s INNER JOIN users u')) {
        const sess = sessions.get(String(args[0]));
        if (!sess) return null;
        const u = users.get(String(sess.user_id));
        if (!u) return null;
        return { ...u, expires_at: sess.expires_at } as T;
      }
      if (s.includes('SELECT meta_json FROM safe_meta WHERE owner_id = ?')) {
        return (safeMeta.get(String(args[0])) as T) || null;
      }
      if (s.includes('SELECT cipher_data FROM file_chunks WHERE owner_id = ? AND file_id = ? AND chunk_index = ?')) {
        return (chunks.get(`${args[0]}::${args[1]}::${args[2]}`) as T) || null;
      }
      return null;
    },
    async all() {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s.includes('FROM folders WHERE owner_id = ?')) {
        return { results: Array.from(folders.values()).filter((r) => r.owner_id === args[0]) };
      }
      if (s.includes('FROM files WHERE owner_id = ?')) {
        return { results: Array.from(files.values()).filter((r) => r.owner_id === args[0]) };
      }
      return { results: [] };
    },
    async run() {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s.startsWith('INSERT INTO users')) {
        const [id, email, name, avatar_initials, password_salt, password_hash, created_at] = args;
        users.set(String(id), { id, email, name, avatar_initials, password_salt, password_hash, created_at });
      } else if (s.startsWith('INSERT INTO sessions')) {
        const [token_hash, user_id, expires_at, created_at] = args;
        sessions.set(String(token_hash), { token_hash, user_id, expires_at, created_at });
      } else if (s.startsWith('DELETE FROM sessions WHERE token_hash = ?')) {
        sessions.delete(String(args[0]));
      } else if (s.startsWith('INSERT INTO folders')) {
        const [id, owner_id, name, parent_id, in_safe, created_at] = args;
        const existing = folders.get(String(id));
        if (!existing || existing.owner_id === owner_id) {
          folders.set(String(id), { id, owner_id, name, parent_id, in_safe, created_at });
        }
      } else if (s.startsWith('DELETE FROM folders WHERE id = ? AND owner_id = ?')) {
        const existing = folders.get(String(args[0]));
        if (existing && existing.owner_id === args[1]) folders.delete(String(args[0]));
      } else if (s.startsWith('INSERT INTO files')) {
        const [id, owner_id, name, encrypted_name_hex, encrypted_name_iv, folder_id, mime_type, category, size_bytes, sha256, in_safe, starred, trashed, trashed_at, chunk_count, chunks_json, thumbnail_data_url, created_at, updated_at] = args;
        const existing = files.get(String(id));
        if (!existing || existing.owner_id === owner_id) {
          files.set(String(id), { id, owner_id, name, encrypted_name_hex, encrypted_name_iv, folder_id, mime_type, category, size_bytes, sha256, in_safe, starred, trashed, trashed_at, chunk_count, chunks_json, thumbnail_data_url, created_at, updated_at });
        }
      } else if (s.startsWith('DELETE FROM file_chunks WHERE file_id = ? AND owner_id = ?')) {
        for (const [k, v] of chunks.entries()) {
          if (v.file_id === args[0] && v.owner_id === args[1]) chunks.delete(k);
        }
      } else if (s.startsWith('DELETE FROM files WHERE id = ? AND owner_id = ?')) {
        const existing = files.get(String(args[0]));
        if (existing && existing.owner_id === args[1]) files.delete(String(args[0]));
      } else if (s.startsWith('INSERT INTO safe_meta')) {
        safeMeta.set(String(args[0]), { meta_json: args[1], updated_at: args[2] });
      } else if (s.startsWith('INSERT INTO file_chunks')) {
        const [owner_id, file_id, chunk_index, cipher_data, created_at] = args;
        chunks.set(`${owner_id}::${file_id}::${chunk_index}`, { owner_id, file_id, chunk_index, cipher_data, created_at });
      }
      return { success: true };
    },
  });

  return {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => Promise.all(stmts.map((s) => s.run())),
  } as unknown as Parameters<typeof worker.fetch>[1]['DB'];
}

describe('Cloudflare Worker multi-user isolation integration tests', () => {
  it('enforces strict owner_id isolation across unlimited independent users', async () => {
    const env = { DB: createMockD1() };
    const call = (path: string, init?: RequestInit) =>
      worker.fetch(new Request(`https://api.test${path}`, init), env);

    // Unauthenticated request blocked
    expect((await call('/api/vault/snapshot')).status).toBe(401);

    // Register 3 separate users
    const reg = async (name: string, email: string, password: string) => {
      const r = await call('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      expect(r.status).toBe(201);
      return (await r.json()) as { token: string; user: { id: string } };
    };

    const ravi = await reg('Ravi', 'ravi@test.com', 'ravi1234');
    const krishna = await reg('Krishna', 'krishna@test.com', 'krish1234');
    const priya = await reg('Priya', 'priya@test.com', 'priya1234');

    // Duplicate email rejected
    const dup = await call('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Fake', email: 'ravi@test.com', password: 'password' }),
    });
    expect(dup.status).toBe(409);

    // Wrong password rejected
    const badPw = await call('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@test.com', password: 'wrong' }),
    });
    expect(badPw.status).toBe(401);

    // Ravi uploads folder, file, and encrypted chunk
    const raviAuth = { Authorization: `Bearer ${ravi.token}`, 'Content-Type': 'application/json' };
    await call('/api/vault/folders', { method: 'PUT', headers: raviAuth, body: JSON.stringify({ id: 'fld_r', name: 'Ravi Photos' }) });
    await call('/api/vault/files', { method: 'PUT', headers: raviAuth, body: JSON.stringify({ id: 'file_r', name: 'ravi_pic.png', sizeBytes: 42 }) });
    await call('/api/vault/chunks/file_r/0', { method: 'PUT', headers: { Authorization: `Bearer ${ravi.token}` }, body: new Uint8Array([9, 8, 7, 6]) });

    // Krishna & Priya snapshots MUST be 100% empty
    for (const other of [krishna, priya]) {
      const snap = await (await call('/api/vault/snapshot', { headers: { Authorization: `Bearer ${other.token}` } })).json() as { files: unknown[]; folders: unknown[] };
      expect(snap.files).toHaveLength(0);
      expect(snap.folders).toHaveLength(0);
      // Direct chunk read blocked (404)
      expect((await call('/api/vault/chunks/file_r/0', { headers: { Authorization: `Bearer ${other.token}` } })).status).toBe(404);
      // Cross-user delete has zero effect on Ravi's data
      await call('/api/vault/files/file_r', { method: 'DELETE', headers: { Authorization: `Bearer ${other.token}` } });
    }

    // Ravi's data remains untouched
    const raviSnap = await (await call('/api/vault/snapshot', { headers: { Authorization: `Bearer ${ravi.token}` } })).json() as { files: Array<{ id: string }>; folders: Array<{ id: string }> };
    expect(raviSnap.files.map((f) => f.id)).toEqual(['file_r']);
    expect(raviSnap.folders.map((f) => f.id)).toEqual(['fld_r']);

    // Logout invalidates session token immediately
    await call('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${ravi.token}` } });
    expect((await call('/api/vault/snapshot', { headers: { Authorization: `Bearer ${ravi.token}` } })).status).toBe(401);
  });
});
