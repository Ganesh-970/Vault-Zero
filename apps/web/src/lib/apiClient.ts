// Optional Cloudflare Workers + D1 API client.
// When VITE_API_URL is configured (after deploying apps/api), all accounts, files, folders,
// safe metadata & encrypted chunks sync to Cloudflare D1 with strict server-side owner_id isolation.

import type { FileItem, FolderItem, SafeMeta, UserProfile } from '../types';

const TOKEN_KEY = 'vz_cloud_session_token_v1';

export function getApiBaseUrl(): string | null {
  const url = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  return url ? url.replace(/\/+$/, '') : null;
}

export function getSessionToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setSessionToken(token: string | null): void {
  if (!token) localStorage.removeItem(TOKEN_KEY);
  else localStorage.setItem(TOKEN_KEY, token);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = getApiBaseUrl();
  if (!base) throw new Error('Cloud API URL not configured');
  const token = getSessionToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && typeof init.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${base}${path}`, { ...init, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error((err as { error?: string }).error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function apiRegister(name: string, email: string, password: string): Promise<UserProfile> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  setSessionToken(res.token);
  return res.user;
}

export async function apiLogin(email: string, password: string): Promise<UserProfile> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setSessionToken(res.token);
  return res.user;
}

export async function apiLogout(): Promise<void> {
  if (getApiBaseUrl() && getSessionToken()) {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  }
  setSessionToken(null);
}

export async function apiFetchVaultSnapshot(): Promise<{
  folders: FolderItem[];
  files: FileItem[];
  safeMeta: SafeMeta | null;
}> {
  return apiFetch('/api/vault/snapshot');
}

export async function apiUpsertFolder(folder: FolderItem): Promise<void> {
  await apiFetch('/api/vault/folders', { method: 'PUT', body: JSON.stringify(folder) });
}

export async function apiDeleteFolder(folderId: string): Promise<void> {
  await apiFetch(`/api/vault/folders/${encodeURIComponent(folderId)}`, { method: 'DELETE' });
}

export async function apiUpsertFile(file: FileItem): Promise<void> {
  await apiFetch('/api/vault/files', { method: 'PUT', body: JSON.stringify(file) });
}

export async function apiDeleteFile(fileId: string): Promise<void> {
  await apiFetch(`/api/vault/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
}

export async function apiPutSafeMeta(meta: SafeMeta): Promise<void> {
  await apiFetch('/api/vault/safe-meta', { method: 'PUT', body: JSON.stringify(meta) });
}

export async function apiPutChunk(fileId: string, index: number, cipher: Uint8Array): Promise<void> {
  const base = getApiBaseUrl();
  const token = getSessionToken();
  if (!base || !token) return;
  await fetch(`${base}/api/vault/chunks/${encodeURIComponent(fileId)}/${index}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
    body: cipher as BodyInit,
  });
}

export async function apiGetChunk(fileId: string, index: number): Promise<Uint8Array | null> {
  const base = getApiBaseUrl();
  const token = getSessionToken();
  if (!base || !token) return null;
  const res = await fetch(`${base}/api/vault/chunks/${encodeURIComponent(fileId)}/${index}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}
