// Fast client-side ZIP builder using fflate (pure JS, ~8 KB, zero server cost).
// Decrypts selected files in parallel and streams a single ZIP preserving nested folder paths.

import { zipSync } from 'fflate';
import type { FileItem, FolderItem } from '../types';
import { downloadAndDecryptFile } from './cloudEngine';

function buildFolderPathMap(folders: FolderItem[]): Map<string, string> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const memo = new Map<string, string>();

  const getPath = (id: string, depth = 0): string => {
    if (depth > 20) return '';
    if (memo.has(id)) return memo.get(id)!;
    const fld = byId.get(id);
    if (!fld) return '';
    const parent = fld.parentId ? getPath(fld.parentId, depth + 1) : '';
    const full = parent ? `${parent}/${fld.name}` : fld.name;
    memo.set(id, full);
    return full;
  };

  for (const f of folders) getPath(f.id);
  return memo;
}

export async function downloadFilesAsZip(params: {
  userId: string;
  files: FileItem[];
  folders: FolderItem[];
  zipName: string;
  standardKey: CryptoKey | null;
  safeKey: CryptoKey | null;
  googleAccessToken?: string;
}): Promise<{ fileCount: number; totalBytes: number; durationMs: number }> {
  const { userId, files, folders, zipName, standardKey, safeKey, googleAccessToken } = params;
  const start = performance.now();
  const pathMap = buildFolderPathMap(folders);
  const entries: Record<string, Uint8Array> = {};
  const usedPaths = new Set<string>();

  await Promise.all(
    files.map(async (f) => {
      const key = f.inSafe ? safeKey : standardKey;
      if (!key) return;
      const res = await downloadAndDecryptFile({
        userId,
        item: f,
        key,
        googleAccessToken,
      });
      const dir = f.folderId ? pathMap.get(f.folderId) || '' : '';
      let targetPath = dir ? `${dir}/${f.name}` : f.name;
      // Disambiguate duplicate names
      let n = 1;
      while (usedPaths.has(targetPath)) {
        const dot = f.name.lastIndexOf('.');
        const base = dot > 0 ? f.name.slice(0, dot) : f.name;
        const ext = dot > 0 ? f.name.slice(dot) : '';
        const candidate = `${base} (${n++})${ext}`;
        targetPath = dir ? `${dir}/${candidate}` : candidate;
      }
      usedPaths.add(targetPath);
      entries[targetPath] = res.bytes;
    })
  );

  const zipped = zipSync(entries, { level: 1 }); // Ultra-fast compression level
  const blob = new Blob([zipped as BlobPart], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipName.endsWith('.zip') ? zipName : `${zipName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {
    fileCount: Object.keys(entries).length,
    totalBytes: zipped.byteLength,
    durationMs: Math.max(1, Math.round(performance.now() - start)),
  };
}
