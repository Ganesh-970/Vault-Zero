import React, { useState } from 'react';
import {
  Smartphone,
  Image as ImageIcon,
  Film,
  FileText,
  FolderArchive,
  Wifi,
  BatteryCharging,
  Lock,
  Trash2,
  Camera,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type { AutoSyncConfig, AutoSyncLogEntry, CloudAccount } from '../types';
import { formatBytes, formatDate } from '../lib/utils';

interface AutoSyncViewProps {
  config: AutoSyncConfig;
  onChange: (next: AutoSyncConfig) => void;
  cloudAccounts: CloudAccount[];
  safeConfigured: boolean;
  syncLog: AutoSyncLogEntry[];
  onSimulateCapture: (kind: 'photo' | 'video' | 'document') => Promise<void>;
}

interface ToggleRowProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

const ToggleSwitch: React.FC<{ checked: boolean; disabled?: boolean; onChange: () => void }> = ({
  checked,
  disabled,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onChange}
    className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
      checked ? 'bg-[var(--emerald)]' : 'bg-[var(--bg-active)] border border-[var(--border-strong)]'
    } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'translate-x-4.5' : 'translate-x-0'
      }`}
    />
  </button>
);

const ToggleRow: React.FC<ToggleRowProps> = ({
  icon,
  title,
  description,
  checked,
  disabled,
  onToggle,
}) => (
  <div className="flex items-center justify-between gap-4 py-3.5 px-4">
    <div className="flex items-start gap-3 min-w-0">
      <div className="w-8.5 h-8.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] flex items-center justify-center shrink-0 mt-0.5">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium leading-tight">{title}</div>
        <div className="text-[12px] text-[var(--fg-muted)] mt-0.5 leading-snug">{description}</div>
      </div>
    </div>
    <ToggleSwitch checked={checked} disabled={disabled} onChange={onToggle} />
  </div>
);

export const AutoSyncView: React.FC<AutoSyncViewProps> = ({
  config,
  onChange,
  cloudAccounts,
  safeConfigured,
  syncLog,
  onSimulateCapture,
}) => {
  const [simulating, setSimulating] = useState<string | null>(null);
  const [lastSyncedMsg, setLastSyncedMsg] = useState<string | null>(null);

  const connectedClouds = cloudAccounts.filter((c) => c.connected);

  const updateCat = (key: keyof AutoSyncConfig['categories']) => {
    onChange({
      ...config,
      categories: { ...config.categories, [key]: !config.categories[key] },
    });
  };

  const handleTest = async (kind: 'photo' | 'video' | 'document') => {
    if (!config.enabled) return;
    setSimulating(kind);
    await onSimulateCapture(kind);
    setSimulating(null);
    setLastSyncedMsg(
      `Captured ${kind} encrypted & uploaded automatically to ${
        config.autoEncryptToSafe ? 'Locked Safe' : config.destinationFolder
      }`
    );
    setTimeout(() => setLastSyncedMsg(null), 4000);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 max-w-4xl space-y-6 animate-fade-in">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-[22px] font-semibold tracking-tight">Mobile Auto-Sync</h1>
          <span
            className={`text-[10.5px] font-mono px-2 py-0.5 rounded-full ${
              config.enabled
                ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                : 'bg-[var(--bg-subtle)] text-[var(--fg-subtle)] border border-[var(--border)]'
            }`}
          >
            {config.enabled ? 'ACTIVE' : 'OFF BY DEFAULT'}
          </span>
        </div>
        <p className="text-[13px] text-[var(--fg-muted)] mt-1">
          On Android & iOS, automatically back up new camera photos, videos, documents, or files to
          your encrypted cloud pool. <strong>Turned OFF by default</strong> — you control every category.
        </p>
      </div>

      {/* Master switch card */}
      <div className="surface rounded-2xl p-5 flex items-center justify-between gap-4 border-[var(--border-strong)]">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              config.enabled ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]' : 'bg-[var(--bg-subtle)] text-[var(--fg-muted)]'
            }`}
          >
            <Smartphone className="w-5.5 h-5.5" />
          </div>
          <div>
            <div className="text-[15px] font-semibold">Auto-Sync on this device</div>
            <div className="text-[12.5px] text-[var(--fg-muted)] mt-0.5">
              {config.enabled
                ? 'Watching selected categories and encrypting new files before upload.'
                : 'Paused. Nothing is uploaded automatically until you switch this on.'}
            </div>
          </div>
        </div>
        <ToggleSwitch
          checked={config.enabled}
          onChange={() => onChange({ ...config, enabled: !config.enabled })}
        />
      </div>

      {/* Category customization */}
      <div className={`surface rounded-2xl overflow-hidden divide-y divide-[var(--border)] transition-opacity ${config.enabled ? '' : 'opacity-60'}`}>
        <div className="px-4 py-2.5 bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--fg-subtle)]">
          What to Auto-Upload (Pick Your Own Mix)
        </div>
        <ToggleRow
          icon={<ImageIcon className="w-4 h-4 text-[var(--indigo)]" />}
          title="Photos & Screenshots"
          description="Every new photo taken with your iOS/Android camera or saved from apps."
          checked={config.categories.photos}
          disabled={!config.enabled}
          onToggle={() => updateCat('photos')}
        />
        <ToggleRow
          icon={<Film className="w-4 h-4 text-[var(--amber)]" />}
          title="Videos"
          description={`Camera & recorded videos up to ${config.maxVideoSizeMB} MB per file.`}
          checked={config.categories.videos}
          disabled={!config.enabled}
          onToggle={() => updateCat('videos')}
        />
        <ToggleRow
          icon={<FileText className="w-4 h-4 text-sky-400" />}
          title="Documents & PDFs"
          description="Receipts, PDFs, Word, Excel, and text notes saved on your phone."
          checked={config.categories.documents}
          disabled={!config.enabled}
          onToggle={() => updateCat('documents')}
        />
        <ToggleRow
          icon={<FolderArchive className="w-4 h-4 text-[var(--fg-muted)]" />}
          title="Other Files & Downloads"
          description="ZIP archives, audio recordings, APKs, and custom watched folders."
          checked={config.categories.otherFiles}
          disabled={!config.enabled}
          onToggle={() => updateCat('otherFiles')}
        />
      </div>

      {/* Smart rules */}
      <div className={`surface rounded-2xl overflow-hidden divide-y divide-[var(--border)] transition-opacity ${config.enabled ? '' : 'opacity-60'}`}>
        <div className="px-4 py-2.5 bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--fg-subtle)]">
          Rules & Destination
        </div>
        <ToggleRow
          icon={<Wifi className="w-4 h-4 text-[var(--emerald)]" />}
          title="Wi-Fi only"
          description="Never burn mobile cellular data while uploading large videos."
          checked={config.wifiOnly}
          disabled={!config.enabled}
          onToggle={() => onChange({ ...config, wifiOnly: !config.wifiOnly })}
        />
        <ToggleRow
          icon={<BatteryCharging className="w-4 h-4 text-[var(--amber)]" />}
          title="Only while charging"
          description="Pause background uploads when battery is not plugged in."
          checked={config.chargingOnly}
          disabled={!config.enabled}
          onToggle={() => onChange({ ...config, chargingOnly: !config.chargingOnly })}
        />
        <ToggleRow
          icon={<Lock className="w-4 h-4 text-[var(--indigo)]" />}
          title="Auto-encrypt straight into Locked Safe"
          description={
            safeConfigured
              ? 'Send synced items directly into your password-protected zero-knowledge Safe.'
              : 'Set up Locked Safe first to enable automatic Safe routing.'
          }
          checked={config.autoEncryptToSafe}
          disabled={!config.enabled || !safeConfigured}
          onToggle={() => onChange({ ...config, autoEncryptToSafe: !config.autoEncryptToSafe })}
        />
        <ToggleRow
          icon={<Trash2 className="w-4 h-4 text-[var(--rose)]" />}
          title="Free phone space after verified upload"
          description="Remove local copy only after SHA-256 cloud checksum passes (OFF for safety)."
          checked={config.deleteLocalAfterUpload}
          disabled={!config.enabled}
          onToggle={() =>
            onChange({ ...config, deleteLocalAfterUpload: !config.deleteLocalAfterUpload })
          }
        />

        <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-[var(--bg-elevated)]">
          <label className="space-y-1.5 text-[12px]">
            <span className="text-[var(--fg-muted)]">Target Cloud</span>
            <select
              disabled={!config.enabled}
              value={config.targetCloud}
              onChange={(e) => onChange({ ...config, targetCloud: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px]"
            >
              <option value="auto">Auto-balance all free clouds</option>
              {connectedClouds.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-[12px]">
            <span className="text-[var(--fg-muted)]">Destination Folder</span>
            <input
              disabled={!config.enabled}
              type="text"
              value={config.destinationFolder}
              onChange={(e) => onChange({ ...config, destinationFolder: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] font-mono"
            />
          </label>
          <label className="space-y-1.5 text-[12px]">
            <span className="text-[var(--fg-muted)]">Max Video Size (MB)</span>
            <input
              disabled={!config.enabled}
              type="number"
              min={10}
              max={10240}
              value={config.maxVideoSizeMB}
              onChange={(e) =>
                onChange({ ...config, maxVideoSizeMB: Math.max(10, Number(e.target.value) || 500) })
              }
              className="w-full h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] font-mono tabular"
            />
          </label>
        </div>
      </div>

      {/* Live interactive simulator */}
      <div className="surface rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[14px] font-semibold flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--emerald)]" />
              Test Auto-Sync Right Now
            </div>
            <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
              Simulate snapping a photo, recording a video, or saving a document on your phone to
              watch it encrypt & land in your cloud folder automatically.
            </p>
          </div>
          {!config.enabled && (
            <span className="text-[11px] font-mono text-[var(--amber)] bg-[var(--amber-soft)] px-2.5 py-1 rounded-full">
              Turn ON Auto-Sync above to test
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            disabled={!config.enabled || !config.categories.photos || simulating !== null}
            onClick={() => handleTest('photo')}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[var(--indigo)]" />
            {simulating === 'photo' ? 'Syncing photo…' : 'Simulate Camera Photo'}
          </button>
          <button
            disabled={!config.enabled || !config.categories.videos || simulating !== null}
            onClick={() => handleTest('video')}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <Film className="w-3.5 h-3.5 text-[var(--amber)]" />
            {simulating === 'video' ? 'Syncing video…' : 'Simulate Phone Video'}
          </button>
          <button
            disabled={!config.enabled || !config.categories.documents || simulating !== null}
            onClick={() => handleTest('document')}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-sky-400" />
            {simulating === 'document' ? 'Syncing doc…' : 'Simulate Saved Document'}
          </button>
        </div>

        {lastSyncedMsg && (
          <div className="text-[12px] text-[var(--emerald)] flex items-center gap-2 pt-1 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {lastSyncedMsg}
          </div>
        )}
      </div>

      {/* Live Auto-Sync Queue / Activity Log */}
      <div className="surface rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
        <div className="px-4 py-2.5 bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--fg-subtle)] flex items-center justify-between">
          <span>Recent Auto-Sync Activity</span>
          <span>{syncLog.length} item{syncLog.length === 1 ? '' : 's'}</span>
        </div>
        {syncLog.length === 0 ? (
          <div className="p-4 text-[12.5px] text-[var(--fg-subtle)]">
            No auto-synced files yet. Toggle Auto-Sync ON and test a capture above.
          </div>
        ) : (
          syncLog.slice(0, 8).map((entry) => (
            <div key={entry.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12.5px]">
              <div className="min-w-0">
                <div className="font-medium truncate">{entry.fileName}</div>
                <div className="text-[11px] text-[var(--fg-subtle)] font-mono">
                  {entry.target} · {formatDate(entry.timestamp)}
                  {entry.inSafe ? ' · SAFE' : ''}
                </div>
              </div>
              <span className="font-mono text-[11.5px] text-[var(--emerald)] shrink-0">
                {formatBytes(entry.sizeBytes)}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="text-[11.5px] text-[var(--fg-subtle)] flex items-center gap-2">
        <ShieldCheck className="w-3.5 h-3.5 text-[var(--emerald)]" />
        These exact settings sync 1:1 with the native Expo Android & iOS background task in{' '}
        <code className="font-mono">apps/mobile/src/autoSyncTask.ts</code>.
      </div>
    </div>
  );
};
