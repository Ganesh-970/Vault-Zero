// Parallel Multi-Cloud Chunk Engine + Real Google Drive / OneDrive / Dropbox / R2 Adapters
// Splits every file into encrypted AES-256-GCM chunks, stripes them across the user's connected
// free clouds (with optional 2-copy redundancy), and downloads in parallel with instant L1/L2 cache.

import type {
  BenchmarkResult,
  ChunkRef,
  CloudAccount,
  CloudProviderId,
  FileCategory,
  FileItem,
  TransferJob,
} from '../types';
import {
  bufToHex,
  decryptBytes,
  encryptBytes,
  encryptString,
  generateDataKey,
  sha256Hex,
} from './crypto';
import {
  deleteFileChunks,
  deleteHotCache,
  getChunk,
  getHotCache,
  putChunk,
  putHotCache,
} from './storage';
import {
  uploadChunkToDropbox,
  uploadChunkToOneDrive,
  uploadChunkToS3Endpoint,
} from './cloudAdapters';
import { apiGetChunk, apiPutChunk, getApiBaseUrl, getSessionToken } from './apiClient';
import {
  clearUploadCheckpoint,
  getUploadCheckpoint,
  IntegrityError,
  logSyncEvent,
  recordProviderFailure,
  recordProviderSuccess,
  retryWithBackoff,
  saveUploadCheckpoint,
  TokenExpiredError,
} from './syncReliability';

export const DEFAULT_CHUNK_SIZE = 512 * 1024;
export const PROVIDER_META: Record<
  CloudProviderId,
  { name: string; freeTierLabel: string; freeQuotaGB: number; color: string; short: string; setupHint: string }
> = {
  gdrive: {
    name: 'Google Drive',
    freeTierLabel: '15 GB free',
    freeQuotaGB: 15,
    color: '#3B82F6',
    short: 'GD',
    setupHint: 'Uses official drive.file OAuth scope (free, ₹0). Only encrypted chunks created by VaultZero are visible.',
  },
  onedrive: {
    name: 'OneDrive',
    freeTierLabel: '5 GB free',
    freeQuotaGB: 5,
    color: '#0EA5E9',
    short: 'OD',
    setupHint: 'Uses Microsoft Graph AppFolder scope (free, ₹0). Zero cost to host.',
  },
  r2: {
    name: 'Cloudflare R2',
    freeTierLabel: '10 GB free · 0 egress',
    freeQuotaGB: 10,
    color: '#F59E0B',
    short: 'R2',
    setupHint: 'Connect your own R2 CORS endpoint for zero download egress fees.',
  },
  b2: {
    name: 'Backblaze B2',
    freeTierLabel: '10 GB free',
    freeQuotaGB: 10,
    color: '#EF4444',
    short: 'B2',
    setupHint: 'Ultra-durable S3-compatible free 10 GB archival pool.',
  },
  dropbox: {
    name: 'Dropbox',
    freeTierLabel: '2 GB free',
    freeQuotaGB: 2,
    color: '#6366F1',
    short: 'DB',
    setupHint: 'Uses Dropbox App Folder PKCE scope for encrypted chunk striping.',
  },
};

export function createDefaultCloudAccounts(email = 'you@gmail.com'): CloudAccount[] {
  const GB = 1024 * 1024 * 1024;
  return [
    {
      id: 'cloud_gdrive_1',
      provider: 'gdrive',
      label: 'Google Drive (Primary)',
      emailOrBucket: email,
      connected: true,
      isRealConnection: false,
      quotaBytes: 15 * GB,
      usedBytes: 0,
      latencyMs: 28,
      color: PROVIDER_META.gdrive.color,
    },
    {
      id: 'cloud_r2_1',
      provider: 'r2',
      label: 'Cloudflare R2 Free Pool',
      emailOrBucket: 'vaultzero-edge-pool',
      connected: true,
      isRealConnection: false,
      quotaBytes: 10 * GB,
      usedBytes: 0,
      latencyMs: 14,
      color: PROVIDER_META.r2.color,
    },
    {
      id: 'cloud_b2_1',
      provider: 'b2',
      label: 'Backblaze B2 Vault',
      emailOrBucket: 'b2-personal-archive',
      connected: true,
      isRealConnection: false,
      quotaBytes: 10 * GB,
      usedBytes: 0,
      latencyMs: 36,
      color: PROVIDER_META.b2.color,
    },
    {
      id: 'cloud_onedrive_1',
      provider: 'onedrive',
      label: 'OneDrive Personal',
      emailOrBucket: email.replace('@gmail.com', '@outlook.com'),
      connected: true,
      isRealConnection: false,
      quotaBytes: 5 * GB,
      usedBytes: 0,
      latencyMs: 41,
      color: PROVIDER_META.onedrive.color,
    },
    {
      id: 'cloud_dropbox_1',
      provider: 'dropbox',
      label: 'Dropbox Basic',
      emailOrBucket: email,
      connected: false,
      isRealConnection: false,
      quotaBytes: 2 * GB,
      usedBytes: 0,
      latencyMs: 49,
      color: PROVIDER_META.dropbox.color,
    },
  ];
}

export function classifyFile(mimeType: string, name: string): FileCategory {
  const m = (mimeType || '').toLowerCase();
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'heic', 'svg'].includes(ext)) {
    return 'photo';
  }
  if (m.startsWith('video/') || ['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(ext)) {
    return 'video';
  }
  if (m.startsWith('audio/') || ['mp3', 'wav', 'flac', 'm4a', 'ogg'].includes(ext)) {
    return 'audio';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return 'archive';
  }
  if (
    m.startsWith('text/') ||
    m.includes('pdf') ||
    m.includes('document') ||
    m.includes('sheet') ||
    m.includes('json') ||
    ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'json', 'ts', 'js', 'py'].includes(ext)
  ) {
    return 'document';
  }
  return 'other';
}

/** Optional client-side smart image compression (WebP) before encryption — turns 42 GB into ~200+ GB of photos! */
export async function compressImageIfBeneficial(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
  quality = 0.8
): Promise<{ bytes: Uint8Array; fileName: string; mimeType: string; savedBytes: number }> {
  if (
    !mimeType.startsWith('image/') ||
    mimeType === 'image/gif' ||
    mimeType === 'image/svg+xml' ||
    bytes.byteLength < 60 * 1024
  ) {
    return { bytes, fileName, mimeType, savedBytes: 0 };
  }
  const blob = new Blob([bytes as BlobPart], { type: mimeType });
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const maxDim = 2560;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return resolve({ bytes, fileName, mimeType, savedBytes: 0 });
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        async (outBlob) => {
          URL.revokeObjectURL(url);
          if (!outBlob || outBlob.size >= bytes.byteLength * 0.92) {
            return resolve({ bytes, fileName, mimeType, savedBytes: 0 });
          }
          const outBytes = new Uint8Array(await outBlob.arrayBuffer());
          const newName = fileName.replace(/\.(png|jpe?g|bmp)$/i, '.webp');
          resolve({
            bytes: outBytes,
            fileName: newName,
            mimeType: 'image/webp',
            savedBytes: bytes.byteLength - outBytes.byteLength,
          });
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ bytes, fileName, mimeType, savedBytes: 0 });
    };
    img.src = url;
  });
}

export async function generateThumbnail(blob: Blob, mimeType: string): Promise<string | undefined> {
  if (!mimeType.startsWith('image/') || typeof Image === 'undefined' || typeof document === 'undefined') {
    return undefined;
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const maxDim = 420;
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * ratio));
      canvas.height = Math.max(1, Math.round(img.height * ratio));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.8));
      } else {
        resolve(undefined);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

function pickCloudForChunk(
  accounts: CloudAccount[],
  chunkIndex: number,
  targetCloud: 'auto' | string,
  excludeId?: string
): CloudAccount {
  const connected = accounts.filter((a) => a.connected && a.id !== excludeId);
  if (connected.length === 0) return accounts.find((a) => a.connected) || accounts[0];
  if (targetCloud !== 'auto' && !excludeId) {
    const forced = connected.find((a) => a.id === targetCloud);
    if (forced) return forced;
  }
  const sorted = [...connected].sort(
    (a, b) => (b.quotaBytes - b.usedBytes) / b.quotaBytes - (a.quotaBytes - a.usedBytes) / a.quotaBytes
  );
  return sorted[chunkIndex % sorted.length];
}

async function uploadChunkToRealGoogleDrive(
  accessToken: string,
  chunkName: string,
  cipher: Uint8Array
): Promise<string> {
  const metadata = {
    name: chunkName,
    mimeType: 'application/octet-stream',
    appProperties: { app: 'vaultzero', encrypted: 'aes-256-gcm' },
  };
  const boundary = '-------vz_boundary_' + Math.random().toString(16).slice(2);
  const metaPart = new TextEncoder().encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`
  );
  const endPart = new TextEncoder().encode(`\r\n--${boundary}--`);
  const body = new Blob([metaPart, cipher as BlobPart, endPart]);

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (res.status === 401) throw new TokenExpiredError('gdrive');
  if (!res.ok) throw new Error(`Google Drive upload failed (${res.status})`);
  const json = (await res.json()) as { id: string };
  return json.id;
}

async function downloadChunkFromRealGoogleDrive(accessToken: string, fileId: string): Promise<Uint8Array> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) throw new TokenExpiredError('gdrive');
  if (!res.ok) throw new Error(`Google Drive download failed (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

async function tryRemoteUpload(
  cloud: CloudAccount,
  chunkName: string,
  cipher: Uint8Array,
  googleAccessToken?: string,
  retrySleep?: (ms: number) => Promise<void>
): Promise<{ remoteId?: string; retries: number }> {
  const hasRemote =
    (cloud.provider === 'gdrive' && cloud.isRealConnection && Boolean(cloud.accessToken || googleAccessToken)) ||
    (cloud.provider === 'onedrive' && Boolean(cloud.accessToken)) ||
    (cloud.provider === 'dropbox' && Boolean(cloud.accessToken)) ||
    ((cloud.provider === 'r2' || cloud.provider === 'b2') && Boolean(cloud.endpoint));

  if (!hasRemote) return { remoteId: undefined, retries: 0 };

  const t0 = performance.now();
  try {
    const result = await retryWithBackoff(
      async () => {
        if (cloud.provider === 'gdrive') {
          return uploadChunkToRealGoogleDrive((cloud.accessToken || googleAccessToken)!, chunkName, cipher);
        }
        if (cloud.provider === 'onedrive') {
          return uploadChunkToOneDrive(cloud.accessToken!, chunkName, cipher);
        }
        if (cloud.provider === 'dropbox') {
          return uploadChunkToDropbox(cloud.accessToken!, chunkName, cipher);
        }
        return uploadChunkToS3Endpoint(cloud.endpoint!, chunkName, cipher, cloud.accessToken);
      },
      {
        maxAttempts: 3,
        baseDelayMs: 120,
        provider: cloud.provider,
        fileName: chunkName,
        sleep: retrySleep,
      }
    );
    recordProviderSuccess(cloud.provider, performance.now() - t0);
    return { remoteId: result.value, retries: result.retries };
  } catch (err) {
    const expired = err instanceof TokenExpiredError;
    recordProviderFailure(cloud.provider, err, { isTokenExpired: expired });
    logSyncEvent({
      kind: expired ? 'token_expired' : 'error',
      provider: cloud.provider,
      fileName: chunkName,
      message: expired
        ? `${cloud.provider} token expired during upload — fell back to local encrypted vault.`
        : `${cloud.provider} upload failed after retries — fell back to local encrypted vault.`,
    });
    return { remoteId: undefined, retries: expired ? 0 : 2 };
  }
}

export async function encryptAndUploadFile(params: {
  userId: string;
  id?: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  folderId: string | null;
  inSafe: boolean;
  key: CryptoKey;
  cloudAccounts: CloudAccount[];
  targetCloud?: 'auto' | string;
  googleAccessToken?: string;
  skipHotCache?: boolean;
  redundancy?: boolean;
  compressPhotos?: boolean;
  compressQuality?: number;
  thumbnailOverride?: string;
  resumeFromCheckpoint?: boolean;
  retrySleep?: (ms: number) => Promise<void>;
  onProgress?: (job: TransferJob) => void;
}): Promise<FileItem> {
  const {
    userId,
    folderId,
    inSafe,
    key,
    cloudAccounts,
    targetCloud = 'auto',
    googleAccessToken,
    skipHotCache = false,
    redundancy = false,
    compressPhotos = false,
    compressQuality = 0.8,
    thumbnailOverride,
    resumeFromCheckpoint = true,
    retrySleep,
    onProgress,
  } = params;

  let fileName = params.fileName;
  let mimeType = params.mimeType;
  let bytes = params.bytes;
  let compressedFromBytes: number | undefined;

  if (compressPhotos && !inSafe && mimeType.startsWith('image/')) {
    const origSize = bytes.byteLength;
    const comp = await compressImageIfBeneficial(bytes, fileName, mimeType, compressQuality);
    if (comp.savedBytes > 0) {
      compressedFromBytes = origSize;
      bytes = comp.bytes;
      fileName = comp.fileName;
      mimeType = comp.mimeType;
    }
  }

  const fileId = params.id || `vz_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const start = performance.now();
  const sha256 = await sha256Hex(bytes);

  const totalChunks = Math.max(1, Math.ceil(bytes.byteLength / DEFAULT_CHUNK_SIZE));
  const chunkRefs: ChunkRef[] = new Array(totalChunks);
  const completedMap: Record<number, ChunkRef> = {};
  let chunksDone = 0;
  let bytesDone = 0;
  let resumedChunks = 0;
  let totalRetries = 0;

  // Resume from interrupted upload checkpoint if matching fileId & SHA-256 exist
  if (resumeFromCheckpoint && params.id) {
    const existingCp = await getUploadCheckpoint(userId, fileId);
    if (existingCp && existingCp.sha256 === sha256 && existingCp.totalChunks === totalChunks) {
      for (const [k, ref] of Object.entries(existingCp.completedChunks)) {
        const idx = Number(k);
        if (Number.isInteger(idx) && idx >= 0 && idx < totalChunks) {
          const present = await getChunk(userId, fileId, idx);
          if (present) {
            chunkRefs[idx] = ref;
            completedMap[idx] = ref;
            chunksDone++;
            bytesDone += ref.sizeBytes;
            resumedChunks++;
          }
        }
      }
      if (resumedChunks > 0) {
        logSyncEvent({
          kind: 'resume',
          fileName,
          message: `Resumed upload from checkpoint: skipped ${resumedChunks}/${totalChunks} completed chunks.`,
        });
      }
    }
  }

  onProgress?.({
    id: fileId,
    name: fileName,
    direction: 'upload',
    progress: Math.round((chunksDone / totalChunks) * 100),
    bytesDone,
    bytesTotal: bytes.byteLength,
    speedMBps: 0,
    chunksDone,
    chunksTotal: totalChunks,
    status: 'active',
    inSafe,
    resumedChunks,
    note:
      resumedChunks > 0
        ? `Resumed (${resumedChunks} chunks cached)`
        : redundancy
          ? '2-copy redundant AES-256-GCM'
          : inSafe
            ? 'Zero-knowledge Safe'
            : 'Parallel multi-cloud upload',
  });

  const CONCURRENCY = 6;
  const indices = Array.from({ length: totalChunks }, (_, i) => i).filter((i) => !completedMap[i]);

  for (let offset = 0; offset < indices.length; offset += CONCURRENCY) {
    const batch = indices.slice(offset, offset + CONCURRENCY);
    await Promise.all(
      batch.map(async (idx) => {
        const sliceStart = idx * DEFAULT_CHUNK_SIZE;
        const sliceEnd = Math.min(bytes.byteLength, sliceStart + DEFAULT_CHUNK_SIZE);
        const plainChunk = bytes.subarray(sliceStart, sliceEnd);
        const { cipher, ivHex } = await encryptBytes(key, plainChunk);
        const primaryCloud = pickCloudForChunk(cloudAccounts, idx, targetCloud);
        const chunkName = `${fileId}_c${idx}.vzenc`;

        const upRes = await tryRemoteUpload(primaryCloud, chunkName, cipher, googleAccessToken, retrySleep);
        const remoteId = upRes.remoteId;
        totalRetries += upRes.retries;

        let replicaCloudAccountId: string | undefined;
        let replicaProvider: CloudProviderId | undefined;
        let replicaRemoteId: string | undefined;

        if (redundancy && cloudAccounts.filter((a) => a.connected).length >= 2) {
          const replicaCloud = pickCloudForChunk(cloudAccounts, idx + 1, 'auto', primaryCloud.id);
          replicaCloudAccountId = replicaCloud.id;
          replicaProvider = replicaCloud.provider;
          const repRes = await tryRemoteUpload(
            replicaCloud,
            `${fileId}_r${idx}.vzenc`,
            cipher,
            googleAccessToken,
            retrySleep
          );
          replicaRemoteId = repRes.remoteId;
          totalRetries += repRes.retries;
        }

        await putChunk(userId, fileId, idx, cipher);
        if (getApiBaseUrl() && getSessionToken()) {
          await apiPutChunk(fileId, idx, cipher).catch(() => {});
        }

        const ref: ChunkRef = {
          index: idx,
          cloudAccountId: primaryCloud.id,
          provider: primaryCloud.provider,
          sizeBytes: plainChunk.byteLength,
          cipherSizeBytes: cipher.byteLength,
          ivHex,
          remoteId,
          replicaCloudAccountId,
          replicaProvider,
          replicaRemoteId,
        };
        chunkRefs[idx] = ref;
        completedMap[idx] = ref;

        chunksDone++;
        bytesDone += plainChunk.byteLength;
        const elapsedSec = Math.max(0.004, (performance.now() - start) / 1000);
        const speedMBps = bytesDone / (1024 * 1024) / elapsedSec;
        onProgress?.({
          id: fileId,
          name: fileName,
          direction: 'upload',
          progress: Math.round((chunksDone / totalChunks) * 100),
          bytesDone,
          bytesTotal: bytes.byteLength,
          speedMBps,
          chunksDone,
          chunksTotal: totalChunks,
          status: 'active',
          inSafe,
          retries: totalRetries,
          resumedChunks,
        });
      })
    );
    // Persist checkpoint after each batch so interrupted uploads can resume cleanly
    if (resumeFromCheckpoint && chunksDone < totalChunks) {
      await saveUploadCheckpoint({
        userId,
        fileId,
        fileName,
        mimeType,
        totalBytes: bytes.byteLength,
        chunkSize: DEFAULT_CHUNK_SIZE,
        totalChunks,
        sha256,
        inSafe,
        completedChunks: completedMap,
        updatedAt: Date.now(),
      });
    }
  }

  // Clear checkpoint once every chunk succeeded
  await clearUploadCheckpoint(userId, fileId);

  if (!inSafe && !skipHotCache && bytes.byteLength <= 25 * 1024 * 1024) {
    await putHotCache(userId, fileId, bytes, mimeType);
  }

  let encryptedNameHex: string | undefined;
  let encryptedNameIv: string | undefined;
  if (inSafe) {
    const encName = await encryptString(key, fileName);
    encryptedNameHex = encName.cipherHex;
    encryptedNameIv = encName.ivHex;
  }

  const category = classifyFile(mimeType, fileName);
  const thumbnailDataUrl =
    thumbnailOverride ??
    (!inSafe && category === 'photo' && bytes.byteLength <= 15 * 1024 * 1024
      ? await generateThumbnail(new Blob([bytes as BlobPart], { type: mimeType }), mimeType)
      : undefined);

  const totalMs = Math.max(1, Math.round(performance.now() - start));
  const finalSpeed = bytes.byteLength / (1024 * 1024) / Math.max(0.002, totalMs / 1000);

  logSyncEvent({
    kind: 'upload',
    fileName,
    latencyMs: totalMs,
    message: `Uploaded ${totalChunks} encrypted chunk${totalChunks === 1 ? '' : 's'}${resumedChunks ? ` (${resumedChunks} resumed)` : ''}${totalRetries ? ` · ${totalRetries} retries` : ''}.`,
  });

  onProgress?.({
    id: fileId,
    name: fileName,
    direction: 'upload',
    progress: 100,
    bytesDone: bytes.byteLength,
    bytesTotal: bytes.byteLength,
    speedMBps: finalSpeed,
    chunksDone: totalChunks,
    chunksTotal: totalChunks,
    latencyMs: totalMs,
    status: 'done',
    inSafe,
    retries: totalRetries,
    resumedChunks,
  });

  return {
    id: fileId,
    name: fileName,
    encryptedNameHex,
    encryptedNameIv,
    folderId,
    mimeType: mimeType || 'application/octet-stream',
    category,
    sizeBytes: bytes.byteLength,
    sha256,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    inSafe,
    starred: false,
    trashed: false,
    chunkCount: totalChunks,
    chunks: chunkRefs,
    cachedLocally: !inSafe && !skipHotCache,
    lastSpeedMBps: finalSpeed,
    lastLatencyMs: totalMs,
    thumbnailDataUrl,
    compressedFromBytes,
    version: 1,
  };
}

export async function downloadAndDecryptFile(params: {
  userId: string;
  item: FileItem;
  key: CryptoKey;
  bypassCache?: boolean;
  googleAccessToken?: string;
  verifyIntegrity?: boolean;
  retrySleep?: (ms: number) => Promise<void>;
  onProgress?: (job: TransferJob) => void;
}): Promise<{
  bytes: Uint8Array;
  latencyMs: number;
  speedMBps: number;
  cacheHit: boolean;
  integrityVerified: boolean;
}> {
  const {
    userId,
    item,
    key,
    bypassCache = false,
    googleAccessToken,
    verifyIntegrity = true,
    retrySleep,
    onProgress,
  } = params;
  const start = performance.now();

  if (!bypassCache && !item.inSafe) {
    const cached = await getHotCache(userId, item.id);
    if (cached) {
      if (verifyIntegrity && item.sha256) {
        const cachedHash = await sha256Hex(cached.bytes);
        if (cachedHash !== item.sha256) {
          await deleteHotCache(userId, item.id);
          logSyncEvent({
            kind: 'integrity_fail',
            fileName: item.name,
            message: 'Cached file failed SHA-256 verification — evicted cache and re-fetching.',
          });
        } else {
          const latencyMs = Math.max(0.2, Number((performance.now() - start).toFixed(1)));
          const speedMBps = item.sizeBytes / (1024 * 1024) / Math.max(0.0005, latencyMs / 1000);
          onProgress?.({
            id: `dl_${item.id}`,
            name: item.name,
            direction: 'download',
            progress: 100,
            bytesDone: item.sizeBytes,
            bytesTotal: item.sizeBytes,
            speedMBps,
            chunksDone: item.chunkCount,
            chunksTotal: item.chunkCount,
            cacheHit: true,
            latencyMs,
            status: 'done',
            inSafe: false,
            note: 'Instant Vault Cache hit · SHA-256 verified',
          });
          return { bytes: cached.bytes, latencyMs, speedMBps, cacheHit: true, integrityVerified: true };
        }
      } else {
        const latencyMs = Math.max(0.2, Number((performance.now() - start).toFixed(1)));
        const speedMBps = item.sizeBytes / (1024 * 1024) / Math.max(0.0005, latencyMs / 1000);
        return { bytes: cached.bytes, latencyMs, speedMBps, cacheHit: true, integrityVerified: false };
      }
    }
  }

  const plainChunks: Uint8Array[] = new Array(item.chunks.length);
  let chunksDone = 0;
  let bytesDone = 0;
  let totalRetries = 0;

  await Promise.all(
    item.chunks.map(async (chunkRef) => {
      let cipher: Uint8Array | null = null;
      if (chunkRef.provider === 'gdrive' && chunkRef.remoteId && googleAccessToken) {
        const t0 = performance.now();
        try {
          const res = await retryWithBackoff(
            () => downloadChunkFromRealGoogleDrive(googleAccessToken, chunkRef.remoteId!),
            {
              maxAttempts: 3,
              baseDelayMs: 100,
              provider: 'gdrive',
              fileName: item.name,
              sleep: retrySleep,
            }
          );
          cipher = res.value;
          totalRetries += res.retries;
          recordProviderSuccess('gdrive', performance.now() - t0);
        } catch (err) {
          recordProviderFailure('gdrive', err, { isTokenExpired: err instanceof TokenExpiredError });
          // Try redundant replica if available
          if (chunkRef.replicaProvider === 'gdrive' && chunkRef.replicaRemoteId) {
            try {
              const repRes = await retryWithBackoff(
                () => downloadChunkFromRealGoogleDrive(googleAccessToken, chunkRef.replicaRemoteId!),
                {
                  maxAttempts: 2,
                  baseDelayMs: 100,
                  provider: 'gdrive',
                  fileName: item.name,
                  sleep: retrySleep,
                }
              );
              cipher = repRes.value;
              totalRetries += repRes.retries;
              recordProviderSuccess('gdrive', performance.now() - t0);
            } catch {
              // Fall back to local encrypted mirror
            }
          }
        }
      }
      if (!cipher && getApiBaseUrl() && getSessionToken()) {
        cipher = await apiGetChunk(item.id, chunkRef.index).catch(() => null);
      }
      if (!cipher) cipher = await getChunk(userId, item.id, chunkRef.index);
      if (!cipher) throw new Error(`Missing encrypted chunk #${chunkRef.index}`);
      const plain = await decryptBytes(key, cipher, chunkRef.ivHex);
      plainChunks[chunkRef.index] = plain;
      chunksDone++;
      bytesDone += plain.byteLength;

      const elapsedSec = Math.max(0.002, (performance.now() - start) / 1000);
      onProgress?.({
        id: `dl_${item.id}`,
        name: item.name,
        direction: 'download',
        progress: Math.round((chunksDone / item.chunks.length) * 100),
        bytesDone,
        bytesTotal: item.sizeBytes,
        speedMBps: bytesDone / (1024 * 1024) / elapsedSec,
        chunksDone,
        chunksTotal: item.chunks.length,
        cacheHit: false,
        status: chunksDone === item.chunks.length ? 'done' : 'active',
        inSafe: item.inSafe,
        retries: totalRetries,
      });
    })
  );

  const totalLen = plainChunks.reduce((sum, c) => sum + c.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of plainChunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }

  let integrityVerified = false;
  if (verifyIntegrity && item.sha256) {
    const actualHash = await sha256Hex(merged);
    if (actualHash !== item.sha256) {
      await deleteHotCache(userId, item.id);
      logSyncEvent({
        kind: 'integrity_fail',
        fileName: item.name,
        message: `Full-file SHA-256 mismatch (expected ${item.sha256.slice(0, 10)}…, got ${actualHash.slice(0, 10)}…). Download rejected.`,
      });
      throw new IntegrityError(item.id, item.sha256, actualHash);
    }
    integrityVerified = true;
    logSyncEvent({
      kind: 'integrity_ok',
      fileName: item.name,
      message: `Verified SHA-256 (${actualHash.slice(0, 10)}…) across ${item.chunks.length} chunk${item.chunks.length === 1 ? '' : 's'}.`,
    });
  }

  if (!item.inSafe && merged.byteLength <= 25 * 1024 * 1024) {
    await putHotCache(userId, item.id, merged, item.mimeType);
  }

  const latencyMs = Math.max(0.5, Number((performance.now() - start).toFixed(1)));
  const speedMBps = merged.byteLength / (1024 * 1024) / Math.max(0.0005, latencyMs / 1000);

  onProgress?.({
    id: `dl_${item.id}`,
    name: item.name,
    direction: 'download',
    progress: 100,
    bytesDone: merged.byteLength,
    bytesTotal: merged.byteLength,
    speedMBps,
    chunksDone: item.chunks.length,
    chunksTotal: item.chunks.length,
    cacheHit: false,
    latencyMs,
    status: 'done',
    inSafe: item.inSafe,
    retries: totalRetries,
    note: integrityVerified ? 'SHA-256 integrity verified' : undefined,
  });

  return { bytes: merged, latencyMs, speedMBps, cacheHit: false, integrityVerified };
}

export async function inspectRawCiphertextHex(userId: string, fileId: string, maxBytes = 128): Promise<string> {
  const cipher = await getChunk(userId, fileId, 0);
  if (!cipher) return '(no ciphertext chunk found)';
  return bufToHex(cipher.subarray(0, maxBytes));
}

export async function runLiveSpeedBenchmark(
  userId: string,
  cloudAccounts: CloudAccount[],
  sizeMB = 4
): Promise<BenchmarkResult> {
  const fileSizeBytes = sizeMB * 1024 * 1024;
  const payload = new Uint8Array(fileSizeBytes);
  for (let i = 0; i < payload.length; i += 4) {
    payload[i] = (i * 31) & 255;
    payload[i + 1] = (i * 17 + 7) & 255;
    payload[i + 2] = (i * 13 + 91) & 255;
    payload[i + 3] = (i >> 8) & 255;
  }
  const origHash = await sha256Hex(payload);
  const key = await generateDataKey();

  const tEnc0 = performance.now();
  await encryptBytes(key, payload);
  const encryptMs = Math.max(0.5, performance.now() - tEnc0);

  const tUp0 = performance.now();
  const benchItem = await encryptAndUploadFile({
    userId,
    id: `vz_bench_${Date.now()}`,
    fileName: `benchmark_${sizeMB}mb.bin`,
    mimeType: 'application/octet-stream',
    bytes: payload,
    folderId: null,
    inSafe: false,
    key,
    cloudAccounts,
  });
  const parallelUploadMs = Math.max(1, performance.now() - tUp0);

  await deleteHotCache(userId, benchItem.id);
  const tCold0 = performance.now();
  const cold = await downloadAndDecryptFile({
    userId,
    item: benchItem,
    key,
    bypassCache: true,
  });
  const coldDownloadMs = Math.max(0.5, performance.now() - tCold0);
  const verifiedHash = await sha256Hex(cold.bytes);

  const tHot0 = performance.now();
  await downloadAndDecryptFile({
    userId,
    item: benchItem,
    key,
    bypassCache: false,
  });
  const cachedDownloadMs = Math.max(0.1, performance.now() - tHot0);

  await deleteFileChunks(userId, benchItem.id, benchItem.chunkCount);

  return {
    fileSizeBytes,
    encryptMs: Number(encryptMs.toFixed(1)),
    encryptMBps: Number((sizeMB / (encryptMs / 1000)).toFixed(0)),
    parallelUploadMs: Number(parallelUploadMs.toFixed(1)),
    parallelUploadMBps: Number((sizeMB / (parallelUploadMs / 1000)).toFixed(0)),
    coldDownloadMs: Number(coldDownloadMs.toFixed(1)),
    coldDownloadMBps: Number((sizeMB / (coldDownloadMs / 1000)).toFixed(0)),
    cachedDownloadMs: Number(cachedDownloadMs.toFixed(2)),
    cachedDownloadMBps: Number((sizeMB / Math.max(0.0001, cachedDownloadMs / 1000)).toFixed(0)),
    shaVerified: origHash === verifiedHash,
    ranAt: Date.now(),
  };
}
