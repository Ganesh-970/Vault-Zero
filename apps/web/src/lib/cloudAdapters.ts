// Real cross-device encrypted index sync (vaultzero-index.enc) + live cloud provider adapters.
// All data is encrypted client-side with AES-256-GCM before leaving the browser.

import type { CloudAccount, FileItem, FolderItem, SafeMeta } from '../types';
import { decryptString, encryptString } from './crypto';
import { TokenExpiredError } from './syncReliability';

export interface CrossDeviceIndex {
  version: 1;
  updatedAt: number;
  files: FileItem[];
  folders: FolderItem[];
  safeMeta: SafeMeta | null;
}

const INDEX_FILE_NAME = 'vaultzero-index.enc';

/** Push AES-256-GCM encrypted index to Google Drive appDataFolder (or drive.file root) */
export async function pushEncryptedIndexToGoogleDrive(
  accessToken: string,
  key: CryptoKey,
  index: CrossDeviceIndex
): Promise<{ fileId: string; syncedAt: number }> {
  const { cipherHex, ivHex } = await encryptString(key, JSON.stringify(index));
  const payload = JSON.stringify({ v: 1, ivHex, cipherHex, updatedAt: index.updatedAt });

  // Look up existing index file first
  const q = encodeURIComponent(`name='${INDEX_FILE_NAME}' and trashed=false`);
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (searchRes.status === 401) throw new TokenExpiredError('gdrive');
  if (!searchRes.ok) throw new Error(`Drive index search failed (${searchRes.status})`);
  const searchJson = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const existingId = searchJson.files?.[0]?.id;

  if (existingId) {
    const updateRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: payload,
      }
    );
    if (!updateRes.ok) throw new Error(`Drive index update failed (${updateRes.status})`);
    return { fileId: existingId, syncedAt: Date.now() };
  }

  const boundary = '-------vz_idx_' + Math.random().toString(16).slice(2);
  const metadata = { name: INDEX_FILE_NAME, mimeType: 'application/json' };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${payload}\r\n--${boundary}--`;

  const createRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  if (!createRes.ok) throw new Error(`Drive index create failed (${createRes.status})`);
  const created = (await createRes.json()) as { id: string };
  return { fileId: created.id, syncedAt: Date.now() };
}

/** Pull and decrypt vaultzero-index.enc from Google Drive */
export async function pullEncryptedIndexFromGoogleDrive(
  accessToken: string,
  key: CryptoKey
): Promise<CrossDeviceIndex | null> {
  const q = encodeURIComponent(`name='${INDEX_FILE_NAME}' and trashed=false`);
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (searchRes.status === 401) throw new TokenExpiredError('gdrive');
  if (!searchRes.ok) throw new Error(`Drive index search failed (${searchRes.status})`);
  const searchJson = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const existingId = searchJson.files?.[0]?.id;
  if (!existingId) return null;

  const dlRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${existingId}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!dlRes.ok) throw new Error(`Drive index download failed (${dlRes.status})`);
  const env = (await dlRes.json()) as { ivHex: string; cipherHex: string };
  const plain = await decryptString(key, env.cipherHex, env.ivHex);
  return JSON.parse(plain) as CrossDeviceIndex;
}

/** Upload an encrypted chunk to OneDrive AppFolder via Microsoft Graph API */
export async function uploadChunkToOneDrive(
  accessToken: string,
  chunkName: string,
  cipher: Uint8Array
): Promise<string> {
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/me/drive/special/approot:/${encodeURIComponent(chunkName)}:/content`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/octet-stream',
      },
      body: cipher as BodyInit,
    }
  );
  if (res.status === 401) throw new TokenExpiredError('onedrive');
  if (!res.ok) throw new Error(`OneDrive upload failed (${res.status})`);
  const json = (await res.json()) as { id: string };
  return json.id;
}

/** Upload an encrypted chunk to Dropbox App Folder */
export async function uploadChunkToDropbox(
  accessToken: string,
  chunkName: string,
  cipher: Uint8Array
): Promise<string> {
  const res = await fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': JSON.stringify({
        path: `/${chunkName}`,
        mode: 'overwrite',
        mute: true,
      }),
    },
    body: cipher as BodyInit,
  });
  if (res.status === 401) throw new TokenExpiredError('dropbox');
  if (!res.ok) throw new Error(`Dropbox upload failed (${res.status})`);
  const json = (await res.json()) as { id: string };
  return json.id;
}

/** Upload an encrypted chunk to a user's CORS-enabled Cloudflare R2 / Backblaze B2 / S3 presigned endpoint */
export async function uploadChunkToS3Endpoint(
  endpointUrl: string,
  chunkName: string,
  cipher: Uint8Array,
  bearerToken?: string
): Promise<string> {
  const url = `${endpointUrl.replace(/\/+$/, '')}/${encodeURIComponent(chunkName)}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  const res = await fetch(url, { method: 'PUT', headers, body: cipher as BodyInit });
  if (res.status === 401) throw new TokenExpiredError('r2');
  if (!res.ok) throw new Error(`S3/R2 upload failed (${res.status})`);
  return url;
}

/** Dispatch helper that checks whether a CloudAccount has live remote tokens configured */
export function hasLiveRemoteAdapter(account: CloudAccount, googleAccessToken?: string): boolean {
  if (account.provider === 'gdrive') return Boolean(account.isRealConnection && (account.accessToken || googleAccessToken));
  if (account.provider === 'onedrive' || account.provider === 'dropbox') return Boolean(account.accessToken);
  if (account.provider === 'r2' || account.provider === 'b2') return Boolean(account.endpoint);
  return false;
}
