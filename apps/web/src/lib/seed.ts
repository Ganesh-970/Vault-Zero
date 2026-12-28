// Procedural high-craft seed files so VaultZero looks breathtaking immediately on first launch.
// All files are genuinely encrypted with AES-256-GCM and stored in IndexedDB chunks.

import type { CloudAccount, FileItem, FolderItem } from '../types';
import { encryptAndUploadFile } from './cloudEngine';

function paintMinimalArtwork(
  width: number,
  height: number,
  variant: 'dusk' | 'nordic' | 'monolith' | 'studio'
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'dusk') {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, '#0F172A');
    g.addColorStop(0.55, '#1E293B');
    g.addColorStop(1, '#334155');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    const sun = ctx.createRadialGradient(width * 0.68, height * 0.36, 10, width * 0.68, height * 0.36, width * 0.42);
    sun.addColorStop(0, 'rgba(251, 191, 36, 0.85)');
    sun.addColorStop(0.25, 'rgba(245, 158, 11, 0.28)');
    sun.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, height);

    // Layered minimal mountain silhouettes
    ctx.fillStyle = '#141B29';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.bezierCurveTo(width * 0.24, height * 0.56, width * 0.42, height * 0.78, width * 0.68, height * 0.58);
    ctx.bezierCurveTo(width * 0.84, height * 0.48, width * 0.92, height * 0.6, width, height * 0.54);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.82);
    ctx.bezierCurveTo(width * 0.3, height * 0.7, width * 0.58, height * 0.88, width, height * 0.72);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 'nordic') {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, '#E2E8F0');
    g.addColorStop(0.65, '#CBD5E1');
    g.addColorStop(1, '#94A3B8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    const orb = ctx.createRadialGradient(width * 0.32, height * 0.28, 8, width * 0.32, height * 0.28, width * 0.26);
    orb.addColorStop(0, 'rgba(255,255,255,0.95)');
    orb.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.75);
    ctx.lineTo(width * 0.35, height * 0.55);
    ctx.lineTo(width * 0.65, height * 0.71);
    ctx.lineTo(width * 0.88, height * 0.52);
    ctx.lineTo(width, height * 0.64);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.globalAlpha = 0.82;
    ctx.fillRect(0, height * 0.78, width, height * 0.22);
    ctx.globalAlpha = 1;
  } else if (variant === 'monolith') {
    ctx.fillStyle = '#0A0A0D';
    ctx.fillRect(0, 0, width, height);
    const g = ctx.createRadialGradient(width * 0.5, height * 0.5, 10, width * 0.5, height * 0.5, width * 0.5);
    g.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
    g.addColorStop(0.5, 'rgba(99, 102, 241, 0.14)');
    g.addColorStop(1, 'rgba(10, 10, 13, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.5, 80 + i * 52, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#F4F4F5';
    ctx.beginPath();
    ctx.roundRect(width * 0.42, height * 0.28, width * 0.16, height * 0.44, 18);
    ctx.fill();
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, 14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, '#18181B');
    g.addColorStop(1, '#27272A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#F4F4F5';
    ctx.globalAlpha = 0.08;
    ctx.fillRect(width * 0.12, height * 0.18, width * 0.76, height * 0.64);
    ctx.globalAlpha = 1;

    const accent = ctx.createLinearGradient(width * 0.2, height * 0.2, width * 0.8, height * 0.8);
    accent.addColorStop(0, '#6366F1');
    accent.addColorStop(1, '#10B981');
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(width * 0.36, height * 0.52, height * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.roundRect(width * 0.48, height * 0.34, width * 0.28, height * 0.36, 12);
    ctx.fill();
  }

  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return resolve(new Uint8Array());
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

function createSampleWavBytes(): Uint8Array {
  // Pleasant 2.5-second warm ambient chord (44.1kHz mono 16-bit PCM WAV)
  const sampleRate = 22050;
  const duration = 2.5;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const freqs = [220, 277.18, 329.63, 440]; // A major chord
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 4) * Math.max(0, 1 - t / duration);
    let sample = 0;
    for (const f of freqs) sample += Math.sin(2 * Math.PI * f * t) * 0.18;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample * env)) * 32767, true);
  }
  return new Uint8Array(buffer);
}

export async function createInitialSeed(
  userId: string,
  key: CryptoKey,
  cloudAccounts: CloudAccount[]
): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  const now = Date.now();
  const folders: FolderItem[] = [
    { id: 'fld_photos', name: 'Camera Roll', parentId: null, inSafe: false, createdAt: now - 86400_000 * 6 },
    { id: 'fld_docs', name: 'Documents', parentId: null, inSafe: false, createdAt: now - 86400_000 * 4 },
    { id: 'fld_projects', name: 'Projects', parentId: null, inSafe: false, createdAt: now - 86400_000 * 2 },
  ];

  const [imgDusk, imgNordic, imgMonolith, imgStudio] = await Promise.all([
    paintMinimalArtwork(1280, 800, 'dusk'),
    paintMinimalArtwork(1280, 800, 'nordic'),
    paintMinimalArtwork(1280, 800, 'monolith'),
    paintMinimalArtwork(1280, 800, 'studio'),
  ]);

  const welcomeMd = new TextEncoder().encode(`# Welcome to VaultZero

Your minimalist, ₹0-cost encrypted multi-cloud vault.

## What makes this different
- **Multi-Cloud Pool**: Combines Google Drive (15 GB) + Cloudflare R2 (10 GB) + Backblaze B2 (10 GB) + OneDrive (5 GB) + Dropbox (2 GB) into one unified drive.
- **Zero-Knowledge Locked Safe**: Lock sensitive documents behind a Vault Password + 24-word Recovery Key. Even servers cannot read them.
- **Blazing Speed**: Parallel AES-256-GCM chunk downloads + instant local L1/L2 cache (< 1 ms opens).
- **Mobile Auto-Sync (Default OFF)**: On Android & iOS, toggle automatic background backup per file type (Photos, Videos, Documents, Files).

## Try it now
1. Open any image or this document — notice the instant **cache hit speed**.
2. Click **Proof of Privacy** inside any file preview to inspect the real AES-256-GCM ciphertext bytes.
3. Visit **Locked Safe** to set up your Vault Password & save your 24-word Recovery Key.
4. Visit **Viral Hub** to run a live speed benchmark and generate your shareable card.
`);

  const budgetCsv = new TextEncoder().encode(
    `Service,Free Storage,Monthly Cost,Notes\nGoogle Drive,15 GB,₹0,Primary OAuth drive.file scope\nCloudflare R2,10 GB,₹0,Zero egress bandwidth fees\nBackblaze B2,10 GB,₹0,Cold durable encrypted chunks\nOneDrive,5 GB,₹0,Microsoft Graph AppFolder\nDropbox,2 GB,₹0,Optional extra pool\nTotal Combined,42 GB+,₹0,Zero subscription forever\n`
  );

  const archJson = new TextEncoder().encode(
    JSON.stringify(
      {
        app: 'VaultZero',
        encryption: 'AES-256-GCM (WebCrypto API)',
        safeKeyDerivation: 'PBKDF2-SHA256 (120,000 iterations) + 24-word Recovery Key',
        chunking: '512 KB parallel multi-cloud striping',
        cache: 'L1 RAM LRU + L2 IndexedDB hot cache',
        autoSyncDefault: false,
        platforms: ['Web/PWA', 'macOS (Tauri v2)', 'Windows (Tauri v2)', 'Android (Expo)', 'iOS (Expo)'],
      },
      null,
      2
    )
  );

  const wavBytes = createSampleWavBytes();

  const files = await Promise.all([
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_dusk`,
      fileName: 'Alpine_Dusk_Wallpaper.png',
      mimeType: 'image/png',
      bytes: imgDusk,
      folderId: 'fld_photos',
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_nordic`,
      fileName: 'Nordic_Ridge_Morning.png',
      mimeType: 'image/png',
      bytes: imgNordic,
      folderId: 'fld_photos',
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_monolith`,
      fileName: 'VaultZero_Brand_Keynote.png',
      mimeType: 'image/png',
      bytes: imgMonolith,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_studio`,
      fileName: 'Minimal_Studio_Concept.png',
      mimeType: 'image/png',
      bytes: imgStudio,
      folderId: 'fld_projects',
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_welcome`,
      fileName: 'Welcome_to_VaultZero.md',
      mimeType: 'text/markdown',
      bytes: welcomeMd,
      folderId: null,
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_budget`,
      fileName: 'Free_Cloud_Pool_Breakdown.csv',
      mimeType: 'text/csv',
      bytes: budgetCsv,
      folderId: 'fld_docs',
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_arch`,
      fileName: 'vaultzero-architecture.json',
      mimeType: 'application/json',
      bytes: archJson,
      folderId: 'fld_docs',
      inSafe: false,
      key,
      cloudAccounts,
    }),
    encryptAndUploadFile({
      userId,
      id: `${userId}_seed_audio`,
      fileName: 'Ambient_Startup_Chord.wav',
      mimeType: 'audio/wav',
      bytes: wavBytes,
      folderId: 'fld_projects',
      inSafe: false,
      key,
      cloudAccounts,
    }),
  ]);

  // Adjust timestamps & stars for realism
  files[0].starred = true;
  files[2].starred = true;
  files[4].starred = true;
  files.forEach((f, idx) => {
    f.createdAt = now - (idx + 1) * 3_600_000 * 5;
    f.updatedAt = f.createdAt;
  });

  return { folders, files };
}
