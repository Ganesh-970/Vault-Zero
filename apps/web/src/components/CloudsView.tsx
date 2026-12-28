import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Check,
  Plus,
  Link2,
  ShieldCheck,
  Activity,
  Unplug,
  RefreshCw,
  AlertTriangle,
  KeyRound,
  Lock,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { CloudAccount, CloudProviderId } from '../types';
import { PROVIDER_META } from '../lib/cloudEngine';
import {
  getAllProviderHealth,
  getSyncEvents,
  getSyncSummaryStats,
  listConflicts,
  resetProviderHealth,
  subscribeSyncObservability,
  type ConflictResolution,
  type ProviderHealth,
  type SyncConflict,
  type SyncEvent,
} from '../lib/syncReliability';
import { formatBytes } from '../lib/utils';

interface CloudsViewProps {
  accounts: CloudAccount[];
  onToggleConnect: (id: string) => void;
  onAddAccount: (
    provider: CloudProviderId,
    label: string,
    emailOrBucket: string,
    quotaGB: number,
    opts?: { endpoint?: string; accessToken?: string }
  ) => void;
  onPushIndex: () => Promise<void>;
  onPullIndex: () => Promise<void>;
  onResolveConflict?: (conflict: SyncConflict, strategy: ConflictResolution) => void;
  hasGoogleLive: boolean;
  lastIndexSyncAt: number | null;
}

const STATUS_BADGE: Record<ProviderHealth['status'], { label: string; cls: string }> = {
  healthy: { label: 'HEALTHY', cls: 'bg-[var(--emerald-soft)] text-[var(--emerald)]' },
  degraded: { label: 'DEGRADED', cls: 'bg-amber-500/15 text-amber-400' },
  token_expired: { label: 'TOKEN EXPIRED', cls: 'bg-[var(--rose)]/15 text-[var(--rose)]' },
  offline: { label: 'OFFLINE', cls: 'bg-[var(--rose)]/15 text-[var(--rose)]' },
};

export const CloudsView: React.FC<CloudsViewProps> = ({
  accounts,
  onToggleConnect,
  onAddAccount,
  onPushIndex,
  onPullIndex,
  onResolveConflict,
  hasGoogleLive,
  lastIndexSyncAt,
}) => {
  const [adding, setAdding] = useState(false);
  const [provider, setProvider] = useState<CloudProviderId>('gdrive');
  const [label, setLabel] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [syncing, setSyncing] = useState<'push' | 'pull' | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [showEvents, setShowEvents] = useState(false);

  const [healthList, setHealthList] = useState<ProviderHealth[]>(() => getAllProviderHealth());
  const [events, setEvents] = useState<SyncEvent[]>(() => getSyncEvents(20));
  const [conflicts, setConflicts] = useState<SyncConflict[]>(() => listConflicts());
  const [summary, setSummary] = useState(() => getSyncSummaryStats());

  useEffect(() => {
    const refresh = () => {
      setHealthList(getAllProviderHealth());
      setEvents(getSyncEvents(20));
      setConflicts(listConflicts());
      setSummary(getSyncSummaryStats());
    };
    return subscribeSyncObservability(refresh);
  }, []);

  const healthByProvider = new Map(healthList.map((h) => [h.provider, h]));
  const liveConnectedCount = accounts.filter((a) => a.connected && (a.isRealConnection || a.endpoint || a.accessToken)).length;

  const connected = accounts.filter((a) => a.connected);
  const totalFreeBytes = connected.reduce((sum, a) => sum + a.quotaBytes, 0);
  const totalUsedBytes = connected.reduce((sum, a) => sum + a.usedBytes, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const meta = PROVIDER_META[provider];
    onAddAccount(
      provider,
      label.trim() || `${meta.name} #${accounts.filter((a) => a.provider === provider).length + 1}`,
      identifier.trim() || (provider === 'r2' || provider === 'b2' ? 'custom-free-bucket' : 'account@email.com'),
      meta.freeQuotaGB,
      {
        endpoint: endpoint.trim() || undefined,
        accessToken: accessToken.trim() || undefined,
      }
    );
    setLabel('');
    setIdentifier('');
    setEndpoint('');
    setAccessToken('');
    setAdding(false);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Unified Cloud Pool</h1>
          <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">
            Combine free storage from all your cloud accounts into one fast, AES-256-GCM encrypted drive.
          </p>
        </div>
        <button
          onClick={() => setAdding(!adding)}
          className="h-9 px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium flex items-center gap-1.5 hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          Connect another cloud
        </button>
      </div>

      {/* Cross-Device Encrypted Index Sync Bar */}
      <div className="surface rounded-2xl p-4.5 flex flex-wrap items-center justify-between gap-3 border-[var(--border-strong)]">
        <div className="flex items-start gap-3">
          <div className="w-9.5 h-9.5 rounded-xl bg-[var(--emerald-soft)] flex items-center justify-center shrink-0">
            <RefreshCw className={`w-4.5 h-4.5 text-[var(--emerald)] ${syncing ? 'animate-spin' : ''}`} />
          </div>
          <div>
            <div className="text-[13.5px] font-semibold">Cross-Device Encrypted Index (<code className="font-mono text-[12px]">vaultzero-index.enc</code>)</div>
            <div className="text-[12px] text-[var(--fg-muted)] mt-0.5">
              {hasGoogleLive
                ? `Live Google Drive sync active${lastIndexSyncAt ? ` · Last synced ${new Date(lastIndexSyncAt).toLocaleTimeString()}` : ''}`
                : 'Sign in with real Google OAuth (or use Tools → .vzbackup) to sync folders & Safe across Mac, Windows, Android & iOS.'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={syncing !== null}
            onClick={async () => {
              setSyncing('pull');
              await onPullIndex();
              setSyncing(null);
            }}
            className="h-8 px-3 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12px] font-medium"
          >
            Pull Index
          </button>
          <button
            disabled={syncing !== null}
            onClick={async () => {
              setSyncing('push');
              await onPushIndex();
              setSyncing(null);
            }}
            className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12px] font-medium"
          >
            Push Index
          </button>
        </div>
      </div>

      {/* Guided Cloud Onboarding + Key Management Clarity */}
      <div className="surface rounded-2xl p-4.5 space-y-3 border-[var(--border-strong)]">
        <button
          type="button"
          onClick={() => setShowOnboarding((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[var(--emerald)] shrink-0" />
            <span className="text-[13.5px] font-semibold">
              Quick Onboarding — Connect Free Clouds ({liveConnectedCount} live API connected)
            </span>
          </div>
          {showOnboarding ? <ChevronUp className="w-4 h-4 text-[var(--fg-subtle)]" /> : <ChevronDown className="w-4 h-4 text-[var(--fg-subtle)]" />}
        </button>

        {showOnboarding && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[12px]">
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3 border border-[var(--border)]">
                <div className="font-semibold text-[var(--fg)]">1. Pick Free Clouds (₹0)</div>
                <p className="text-[var(--fg-muted)] mt-1">
                  Combine Google Drive (15 GB), Cloudflare R2 (10 GB), Backblaze B2 (10 GB), OneDrive (5 GB), and Dropbox (2 GB).
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3 border border-[var(--border)]">
                <div className="font-semibold text-[var(--fg)]">2. Add OAuth / S3 CORS</div>
                <p className="text-[var(--fg-muted)] mt-1">
                  Click <strong>Connect another cloud</strong> above to attach tokens or bucket URLs (kept strictly on this device).
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3 border border-[var(--border)]">
                <div className="font-semibold text-[var(--fg)]">3. Protect Sensitive Files</div>
                <p className="text-[var(--fg-muted)] mt-1">
                  Enable <strong>2-Copy Redundancy</strong> in Tools for failover, and place private IDs inside <strong>Locked Safe</strong>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11.5px]">
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3 border border-[var(--border)] flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--fg)]">Standard Mode (AES-256-GCM)</div>
                  <div className="text-[var(--fg-muted)] mt-0.5">
                    Key is wrapped with a <strong>non-extractable</strong> IndexedDB wrapping key — never stored plaintext in <code>localStorage</code>. Filenames remain browsable.
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3 border border-[var(--border)] flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--fg)]">Locked Safe (Argon2id + 24 Words)</div>
                  <div className="text-[var(--fg-muted)] mt-0.5">
                    Separate key derived only from your Safe password or 24-word recovery key. Encrypts both names & bytes; never cached on disk.
                  </div>
                </div>
              </div>
            </div>
            <div className="text-[11px] text-amber-400/90 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Pre-audit notice: independent third-party security review is still pending. See <code>SECURITY_AUDIT_CHECKLIST.md</code>.
            </div>
            <div className="text-[11px] text-[var(--fg-subtle)]">
              Quota note: Reaching up to 42 GB requires linking your own eligible free-tier accounts across all 5 providers. Each provider's terms, verification steps (e.g., card on file for Cloudflare R2), egress policies, and file-size limits still apply.
            </div>
          </div>
        )}
      </div>

      {/* Sync Conflict Resolution Queue */}
      {conflicts.length > 0 && (
        <div className="surface rounded-2xl p-4.5 border border-amber-500/40 space-y-3">
          <div className="flex items-center gap-2 text-amber-400 text-[13.5px] font-semibold">
            <AlertTriangle className="w-4 h-4" />
            Sync Conflicts Detected ({conflicts.length})
          </div>
          {conflicts.map((cf) => (
            <div key={cf.id} className="rounded-xl bg-[var(--bg-subtle)] p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold truncate">{cf.fileName}</div>
                <div className="text-[11.5px] text-[var(--fg-muted)] mt-0.5">{cf.reason}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onResolveConflict?.(cf, 'keep_local')}
                  className="h-7.5 px-2.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[11.5px] font-medium"
                >
                  Keep Local
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict?.(cf, 'keep_remote')}
                  className="h-7.5 px-2.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[11.5px] font-medium"
                >
                  Keep Remote
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict?.(cf, 'keep_both')}
                  className="h-7.5 px-2.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11.5px] font-medium"
                >
                  Keep Both
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Observability Dashboard */}
      <div className="surface rounded-2xl p-4.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--emerald)]" />
            <span className="text-[13.5px] font-semibold">Sync Observability & Provider Health</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEvents((v) => !v)}
              className="h-7 px-2.5 rounded-lg border border-[var(--border)] text-[11.5px] text-[var(--fg-muted)] hover:bg-[var(--bg-hover)]"
            >
              {showEvents ? 'Hide log' : `Event log (${events.length})`}
            </button>
            <button
              type="button"
              onClick={() => resetProviderHealth()}
              className="h-7 px-2.5 rounded-lg border border-[var(--border)] text-[11.5px] text-[var(--fg-muted)] hover:bg-[var(--bg-hover)]"
            >
              Reset stats
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 border border-[var(--border)]">
            <div className="text-[10.5px] font-mono uppercase text-[var(--fg-subtle)]">Remote OK</div>
            <div className="text-[18px] font-semibold tabular text-[var(--emerald)]">{summary.totalSuccesses}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 border border-[var(--border)]">
            <div className="text-[10.5px] font-mono uppercase text-[var(--fg-subtle)]">Retries</div>
            <div className="text-[18px] font-semibold tabular">{summary.totalRetries}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 border border-[var(--border)]">
            <div className="text-[10.5px] font-mono uppercase text-[var(--fg-subtle)]">Provider Errors</div>
            <div className={`text-[18px] font-semibold tabular ${summary.totalErrors > 0 ? 'text-amber-400' : ''}`}>
              {summary.totalErrors}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 border border-[var(--border)]">
            <div className="text-[10.5px] font-mono uppercase text-[var(--fg-subtle)]">Integrity Alerts</div>
            <div className={`text-[18px] font-semibold tabular ${summary.integrityFailures > 0 ? 'text-[var(--rose)]' : 'text-[var(--emerald)]'}`}>
              {summary.integrityFailures}
            </div>
          </div>
        </div>
        {summary.expiredProviders.length > 0 && (
          <div className="text-[12px] text-[var(--rose)] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Expired OAuth token detected for: <strong>{summary.expiredProviders.join(', ')}</strong>. Reconnect to resume cloud sync (local encrypted vault remains intact).
          </div>
        )}
        {showEvents && (
          <div className="max-h-48 overflow-y-auto rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] divide-y divide-[var(--border)]">
            {events.length === 0 ? (
              <div className="p-3 text-[12px] text-[var(--fg-subtle)]">No sync events recorded yet in this session.</div>
            ) : (
              events.map((ev) => (
                <div key={ev.id} className="px-3 py-2 flex items-center justify-between gap-3 text-[11.5px]">
                  <div className="min-w-0">
                    <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-hover)] mr-2">{ev.kind}</span>
                    <span className="text-[var(--fg)]">{ev.message}</span>
                  </div>
                  <span className="font-mono text-[10.5px] text-[var(--fg-subtle)] shrink-0">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="surface rounded-2xl p-4">
          <div className="text-[11px] font-mono uppercase text-[var(--fg-subtle)]">Combined Free Space</div>
          <div className="text-[28px] font-semibold tracking-tight mt-1 tabular">{formatBytes(totalFreeBytes, 0)}</div>
          <div className="text-[12px] text-[var(--emerald)] mt-0.5">₹0 / month across {connected.length} clouds</div>
        </div>
        <div className="surface rounded-2xl p-4">
          <div className="text-[11px] font-mono uppercase text-[var(--fg-subtle)]">Encrypted Bytes Stored</div>
          <div className="text-[28px] font-semibold tracking-tight mt-1 tabular">{formatBytes(totalUsedBytes)}</div>
          <div className="text-[12px] text-[var(--fg-muted)] mt-0.5">Balanced across active lanes</div>
        </div>
        <div className="surface rounded-2xl p-4">
          <div className="text-[11px] font-mono uppercase text-[var(--fg-subtle)]">Server Cost to You</div>
          <div className="text-[28px] font-semibold tracking-tight mt-1 text-[var(--emerald)] tabular">₹0</div>
          <div className="text-[12px] text-[var(--fg-muted)] mt-0.5">Files live strictly in your accounts</div>
        </div>
      </div>

      {/* Add new cloud form (with optional real live API endpoint/token) */}
      {adding && (
        <form onSubmit={handleAdd} className="surface rounded-2xl p-5 space-y-4 animate-scale-in">
          <div className="text-[14px] font-semibold">Add Free Cloud Account or S3/R2 Bucket</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as CloudProviderId)}
              className="h-9.5 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px]"
            >
              {(Object.keys(PROVIDER_META) as CloudProviderId[]).map((pid) => (
                <option key={pid} value={pid}>
                  {PROVIDER_META[pid].name} ({PROVIDER_META[pid].freeTierLabel})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nickname (e.g. Work R2)"
              className="h-9.5 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px]"
            />
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={provider === 'r2' || provider === 'b2' ? 'Bucket name' : 'Email address'}
              className="h-9.5 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(provider === 'r2' || provider === 'b2') && (
              <input
                type="url"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="Optional: live CORS upload URL (https://...)"
                className="h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] font-mono"
              />
            )}
            <input
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Optional: live OAuth / Bearer token (stored on-device)"
              className="h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] font-mono"
            />
          </div>
          <p className="text-[12px] text-[var(--fg-muted)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" />
            {PROVIDER_META[provider].setupHint}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdding(false)} className="h-8.5 px-3 rounded-lg border border-[var(--border)] text-[12.5px] font-medium hover:bg-[var(--bg-hover)]">
              Cancel
            </button>
            <button type="submit" className="h-8.5 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium">
              Connect to Pool
            </button>
          </div>
        </form>
      )}

      {/* Pool bar */}
      <div className="surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between text-[12.5px]">
          <span className="font-medium flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[var(--fg-muted)]" />
            Pool Allocation
          </span>
          <span className="font-mono text-[var(--fg-subtle)]">{formatBytes(totalFreeBytes, 0)} total</span>
        </div>
        <div className="h-3 w-full rounded-full overflow-hidden flex gap-0.5 bg-[var(--bg-subtle)]">
          {connected.map((a) => (
            <div
              key={a.id}
              style={{ width: `${totalFreeBytes > 0 ? (a.quotaBytes / totalFreeBytes) * 100 : 0}%`, backgroundColor: a.color }}
              title={`${a.label}: ${formatBytes(a.quotaBytes, 0)}`}
              className="h-full transition-all"
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
          {connected.map((a) => (
            <div key={a.id} className="flex items-center gap-2 text-[12px] text-[var(--fg-muted)]">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: a.color }} />
              <span>{a.label}</span>
              <span className="font-mono text-[var(--fg-subtle)]">{formatBytes(a.quotaBytes, 0)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {accounts.map((acc) => {
          const meta = PROVIDER_META[acc.provider];
          const pHealth = healthByProvider.get(acc.provider);
          const badge = pHealth ? STATUS_BADGE[pHealth.status] : STATUS_BADGE.healthy;
          return (
            <div key={acc.id} className={`surface rounded-2xl p-4.5 flex flex-col justify-between gap-4 transition-all ${acc.connected ? '' : 'opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-[12px] font-semibold text-white shrink-0" style={{ backgroundColor: acc.color }}>
                    {meta.short}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate">{acc.label}</div>
                    <div className="text-[12px] text-[var(--fg-subtle)] truncate font-mono">{acc.emailOrBucket}</div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={`text-[10.5px] font-mono px-2 py-0.5 rounded-full ${acc.connected ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]' : 'bg-[var(--bg-subtle)] text-[var(--fg-subtle)]'}`}>
                    {acc.connected ? (acc.isRealConnection || acc.endpoint || acc.accessToken ? 'LIVE API' : 'CONNECTED') : 'PAUSED'}
                  </span>
                  {acc.connected && pHealth && (pHealth.errorCount > 0 || pHealth.status !== 'healthy') && (
                    <span className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded-full ${badge.cls}`}>
                      {badge.label}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-[12px] text-[var(--fg-muted)] border-t border-[var(--border)] pt-3">
                <div className="flex items-center gap-4 tabular">
                  <span><strong className="text-[var(--fg)] font-mono">{formatBytes(acc.quotaBytes, 0)}</strong> free</span>
                  <span className="flex items-center gap-1 font-mono text-[11px]">
                    <Activity className="w-3 h-3 text-[var(--emerald)]" />
                    {pHealth?.avgLatencyMs ?? acc.latencyMs} ms
                  </span>
                  {pHealth && pHealth.retryCount > 0 && (
                    <span className="font-mono text-[10.5px] text-amber-400">{pHealth.retryCount} retries</span>
                  )}
                </div>
                <button
                  onClick={() => onToggleConnect(acc.id)}
                  className={`h-7.5 px-3 rounded-lg text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
                    acc.connected ? 'border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--rose)] hover:border-[var(--rose)]/30' : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  }`}
                >
                  {acc.connected ? <><Unplug className="w-3 h-3" /> Disconnect</> : <><Link2 className="w-3 h-3" /> Connect</>}
                </button>
              </div>
              {acc.connected && (
                <div className="text-[11px] text-[var(--fg-subtle)] flex items-center gap-1.5 -mt-2">
                  <Check className="w-3 h-3 text-[var(--emerald)]" />
                  {pHealth?.lastError
                    ? `Last issue: ${pHealth.lastError}`
                    : 'Encrypted chunks only · Provider never sees plaintext'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
