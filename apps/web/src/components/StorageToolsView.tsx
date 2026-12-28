import React, { useMemo, useRef, useState } from 'react';
import {
  CopyCheck,
  Image as ImageIcon,
  ShieldCheck,
  Download,
  Upload,
  Laptop,
  Trash2,
  Timer,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type {
  DeviceSession,
  FileItem,
  FolderItem,
  SafeMeta,
  StorageSettings,
} from '../types';
import { exportEncryptedBackup, importEncryptedBackup } from '../lib/crypto';
import { formatBytes, formatDate } from '../lib/utils';

interface StorageToolsViewProps {
  files: FileItem[];
  folders: FolderItem[];
  safeMeta: SafeMeta | null;
  settings: StorageSettings;
  onUpdateSettings: (next: StorageSettings) => void;
  devices: DeviceSession[];
  onRevokeDevice: (id: string) => void;
  onTrashDuplicates: (ids: string[]) => void;
  onRestoreBackup: (data: {
    files?: FileItem[];
    folders?: FolderItem[];
    safeMeta?: SafeMeta | null;
  }) => void;
}

export const StorageToolsView: React.FC<StorageToolsViewProps> = ({
  files,
  folders,
  safeMeta,
  settings,
  onUpdateSettings,
  devices,
  onRevokeDevice,
  onTrashDuplicates,
  onRestoreBackup,
}) => {
  const [backupPass, setBackupPass] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dedupDoneMsg, setDedupDoneMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  // Per-user SHA-256 duplicate detection (preserves strict zero-knowledge!)
  const duplicateGroups = useMemo(() => {
    const map = new Map<string, FileItem[]>();
    for (const f of files) {
      if (f.trashed || f.inSafe) continue;
      const group = map.get(f.sha256) || [];
      group.push(f);
      map.set(f.sha256, group);
    }
    return Array.from(map.values())
      .filter((g) => g.length > 1)
      .map((g) => [...g].sort((a, b) => b.updatedAt - a.updatedAt));
  }, [files]);

  const wastedBytes = useMemo(
    () =>
      duplicateGroups.reduce(
        (sum, group) => sum + group.slice(1).reduce((s, f) => s + f.sizeBytes, 0),
        0
      ),
    [duplicateGroups]
  );

  const compressedSavingsBytes = useMemo(
    () =>
      files.reduce(
        (sum, f) => sum + (f.compressedFromBytes ? Math.max(0, f.compressedFromBytes - f.sizeBytes) : 0),
        0
      ),
    [files]
  );

  const handleRemoveDuplicates = () => {
    const idsToTrash = duplicateGroups.flatMap((g) => g.slice(1).map((f) => f.id));
    if (idsToTrash.length === 0) return;
    onTrashDuplicates(idsToTrash);
    setDedupDoneMsg(`Moved ${idsToTrash.length} duplicate file${idsToTrash.length > 1 ? 's' : ''} to Trash · freed ${formatBytes(wastedBytes)}`);
    setTimeout(() => setDedupDoneMsg(null), 4000);
  };

  const handleExportBackup = async () => {
    if (backupPass.length < 6) {
      setBackupMsg({ ok: false, text: 'Enter at least 6 characters to encrypt your .vzbackup file.' });
      return;
    }
    const raw = await exportEncryptedBackup(backupPass, {
      files,
      folders,
      safeMeta,
      exportedAt: Date.now(),
    });
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaultzero-backup-${new Date().toISOString().slice(0, 10)}.vzbackup`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupMsg({ ok: true, text: 'Encrypted .vzbackup snapshot downloaded (Argon2id + AES-256-GCM).' });
  };

  const handleImportBackup = async (file: File) => {
    if (backupPass.length < 6) {
      setBackupMsg({ ok: false, text: 'Enter the backup password first before importing.' });
      return;
    }
    try {
      const text = await file.text();
      const data = await importEncryptedBackup<{
        files?: FileItem[];
        folders?: FolderItem[];
        safeMeta?: SafeMeta | null;
      }>(backupPass, text);
      onRestoreBackup(data);
      setBackupMsg({ ok: true, text: `Restored ${data.files?.length || 0} file entries from backup.` });
    } catch {
      setBackupMsg({ ok: false, text: 'Wrong password or corrupted .vzbackup file.' });
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 max-w-4xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">Power Tools & Security</h1>
        <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">
          Stretch your ₹0 free cloud pool further and harden your vault — 100% client-side.
        </p>
      </div>

      {/* Smart Duplicate Finder */}
      <div className="surface rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9.5 h-9.5 rounded-xl bg-[var(--emerald-soft)] flex items-center justify-center shrink-0">
              <CopyCheck className="w-4.5 h-4.5 text-[var(--emerald)]" />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold">Smart Duplicate Finder (SHA-256)</h2>
              <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
                Scans strictly inside <em>your own</em> vault so zero-knowledge privacy stays intact.
              </p>
            </div>
          </div>
          {duplicateGroups.length > 0 && (
            <button
              onClick={handleRemoveDuplicates}
              className="h-8.5 px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12px] font-medium"
            >
              Free {formatBytes(wastedBytes)}
            </button>
          )}
        </div>

        {duplicateGroups.length === 0 ? (
          <div className="text-[12.5px] text-[var(--fg-subtle)] flex items-center gap-2 pt-1">
            <CheckCircle2 className="w-4 h-4 text-[var(--emerald)]" />
            Zero duplicate files found — your free cloud space is fully optimized.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl overflow-hidden">
            {duplicateGroups.map((group) => (
              <div key={group[0].sha256} className="px-3.5 py-2.5 flex items-center justify-between text-[12.5px]">
                <div className="min-w-0">
                  <div className="font-medium truncate">{group[0].name}</div>
                  <div className="text-[11px] text-[var(--fg-subtle)] font-mono">
                    {group.length} identical copies · SHA {group[0].sha256.slice(0, 12)}…
                  </div>
                </div>
                <span className="font-mono text-[var(--amber)] text-[11.5px] shrink-0">
                  +{formatBytes(group.slice(1).reduce((s, f) => s + f.sizeBytes, 0))} wasted
                </span>
              </div>
            ))}
          </div>
        )}
        {dedupDoneMsg && (
          <div className="text-[12px] text-[var(--emerald)]">{dedupDoneMsg}</div>
        )}
      </div>

      {/* Compression, Redundancy & Auto-Lock */}
      <div className="surface rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
        <div className="px-4 py-2.5 bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--fg-subtle)]">
          Space & Durability Rules
        </div>

        {/* Smart Photo Compressor */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-8.5 h-8.5 rounded-lg bg-[var(--indigo-soft)] flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4 text-[var(--indigo)]" />
              </div>
              <div>
                <div className="text-[13.5px] font-medium">Smart Photo Compressor (WebP)</div>
                <div className="text-[12px] text-[var(--fg-muted)] mt-0.5">
                  Shrinks large PNG/JPG photos on-device before encryption — turning 42 GB into ~200 GB of photos.
                  {compressedSavingsBytes > 0 && (
                    <span className="text-[var(--emerald)] font-mono ml-1">
                      Saved {formatBytes(compressedSavingsBytes)} so far!
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.compressPhotos}
              onClick={() => onUpdateSettings({ ...settings, compressPhotos: !settings.compressPhotos })}
              className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
                settings.compressPhotos ? 'bg-[var(--emerald)]' : 'bg-[var(--bg-active)] border border-[var(--border-strong)]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                  settings.compressPhotos ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          {settings.compressPhotos && (
            <div className="pl-11 flex items-center gap-3 text-[12px] text-[var(--fg-muted)]">
              <span>Quality</span>
              <input
                type="range"
                min={0.55}
                max={0.92}
                step={0.05}
                value={settings.compressQuality}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, compressQuality: Number(e.target.value) })
                }
                className="flex-1 max-w-xs accent-emerald-500"
              />
              <span className="font-mono w-10">{Math.round(settings.compressQuality * 100)}%</span>
            </div>
          )}
        </div>

        {/* 2-Copy Redundancy */}
        <div className="p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8.5 h-8.5 rounded-lg bg-[var(--amber-soft)] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[var(--amber)]" />
            </div>
            <div>
              <div className="text-[13.5px] font-medium">2-Copy Multi-Cloud Redundancy</div>
              <div className="text-[12px] text-[var(--fg-muted)] mt-0.5">
                Mirror every uploaded chunk onto <strong>2 different free clouds</strong> (e.g. Google Drive + Backblaze B2). Uses 2× space for maximum permanence.
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.redundancyEnabled}
            onClick={() =>
              onUpdateSettings({ ...settings, redundancyEnabled: !settings.redundancyEnabled })
            }
            className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
              settings.redundancyEnabled ? 'bg-[var(--emerald)]' : 'bg-[var(--bg-active)] border border-[var(--border-strong)]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                settings.redundancyEnabled ? 'translate-x-4.5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Safe Auto-Lock Timer */}
        <div className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8.5 h-8.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] flex items-center justify-center shrink-0">
              <Timer className="w-4 h-4 text-[var(--fg-muted)]" />
            </div>
            <div>
              <div className="text-[13.5px] font-medium">Locked Safe Auto-Lock Timer</div>
              <div className="text-[12px] text-[var(--fg-muted)] mt-0.5">
                Automatically wipes Safe keys from RAM after inactivity.
              </div>
            </div>
          </div>
          <select
            value={settings.safeAutoLockMin}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                safeAutoLockMin: Number(e.target.value) as 0 | 1 | 5 | 15,
              })
            }
            className="h-8.5 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px]"
          >
            <option value={1}>After 1 minute</option>
            <option value={5}>After 5 minutes</option>
            <option value={15}>After 15 minutes</option>
            <option value={0}>Never (manual lock)</option>
          </select>
        </div>
      </div>

      {/* Encrypted Backup Snapshot */}
      <div className="surface rounded-2xl p-5 space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--indigo-soft)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4.5 h-4.5 text-[var(--indigo)]" />
          </div>
          <div>
            <h2 className="text-[14.5px] font-semibold">Encrypted Manifest Backup (.vzbackup)</h2>
            <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
              Export your folders, file index, and Safe metadata locked with{' '}
              <strong>Argon2id (WASM) + AES-256-GCM</strong> so you can move between devices anytime.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            value={backupPass}
            onChange={(e) => setBackupPass(e.target.value)}
            placeholder="Backup password (min 6 chars)"
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px]"
          />
          <button
            onClick={handleExportBackup}
            className="h-9 px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".vzbackup,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportBackup(f);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => importRef.current?.click()}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Restore
          </button>
        </div>
        {backupMsg && (
          <div
            className={`text-[12px] flex items-center gap-1.5 ${
              backupMsg.ok ? 'text-[var(--emerald)]' : 'text-[var(--rose)]'
            }`}
          >
            {backupMsg.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            {backupMsg.text}
          </div>
        )}
      </div>

      {/* Active Devices & Sessions */}
      <div className="surface rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
        <div className="px-4 py-2.5 bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--fg-subtle)]">
          Active Devices & Sessions
        </div>
        {devices.map((d) => (
          <div key={d.id} className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Laptop className="w-4 h-4 text-[var(--fg-muted)] shrink-0" />
              <div className="min-w-0">
                <div className="text-[13px] font-medium flex items-center gap-2">
                  <span className="truncate">{d.name}</span>
                  {d.isCurrent && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--emerald-soft)] text-[var(--emerald)]">
                      THIS DEVICE
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--fg-subtle)]">
                  {d.platform} · Last active {formatDate(d.lastActiveAt)}
                </div>
              </div>
            </div>
            {!d.isCurrent && (
              <button
                onClick={() => onRevokeDevice(d.id)}
                className="h-7.5 px-2.5 rounded-lg text-[11.5px] font-medium text-[var(--rose)] hover:bg-[var(--rose-soft)] flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Revoke
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
