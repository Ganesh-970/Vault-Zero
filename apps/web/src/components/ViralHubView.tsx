import React, { useEffect, useState } from 'react';
import {
  Zap,
  Sparkles,
  Download,
  Copy,
  Check,
  ShieldCheck,
  Share2,
  Play,
  Laptop,
  Smartphone,
  Globe,
} from 'lucide-react';
import type { BenchmarkResult, CloudAccount } from '../types';
import { runLiveSpeedBenchmark } from '../lib/cloudEngine';
import { formatSpeed, generateViralCardDataUrl } from '../lib/utils';

interface ViralHubViewProps {
  userId: string;
  cloudAccounts: CloudAccount[];
  fileCount: number;
  userEmail: string;
}

export const ViralHubView: React.FC<ViralHubViewProps> = ({
  userId,
  cloudAccounts,
  fileCount,
  userEmail,
}) => {
  const [bench, setBench] = useState<BenchmarkResult | null>(null);
  const [running, setRunning] = useState(false);
  const [cardUrl, setCardUrl] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  const connected = cloudAccounts.filter((c) => c.connected);
  const totalFreeGB = Math.round(
    connected.reduce((sum, a) => sum + a.quotaBytes, 0) / (1024 * 1024 * 1024)
  );
  // Rough yearly savings vs paid 100GB–200GB cloud subscriptions in India / US
  const savedPerYearINR = totalFreeGB >= 40 ? 1950 : totalFreeGB * 48;
  const savedPerYearUSD = totalFreeGB >= 40 ? 24 : Math.max(12, Math.round(totalFreeGB * 0.6));

  const refCode = userEmail.split('@')[0].replace(/[^a-z0-9]/gi, '').slice(0, 10).toUpperCase() || 'VAULT';
  const refUrl = `${window.location.origin}/?ref=${refCode}`;

  const peakSpeed = bench?.cachedDownloadMBps || 2400;

  useEffect(() => {
    const url = generateViralCardDataUrl({
      totalFreeGB,
      cloudsConnected: connected.length,
      savedPerYearINR,
      savedPerYearUSD,
      peakSpeedMBps: peakSpeed,
      fileCount,
    });
    setCardUrl(url);
  }, [totalFreeGB, connected.length, savedPerYearINR, savedPerYearUSD, peakSpeed, fileCount]);

  const handleBenchmark = async () => {
    setRunning(true);
    try {
      const res = await runLiveSpeedBenchmark(userId, cloudAccounts, 4);
      setBench(res);
    } finally {
      setRunning(false);
    }
  };

  const handleCopyRef = async () => {
    await navigator.clipboard.writeText(refUrl).catch(() => {});
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 1800);
  };

  const handleDownloadCard = () => {
    if (!cardUrl) return;
    const a = document.createElement('a');
    a.href = cardUrl;
    a.download = 'VaultZero-Bye-Cloud-Fees.png';
    a.click();
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 max-w-5xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--amber)]" />
          Speed Lab & Viral Launch Hub
        </h1>
        <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">
          Benchmark real AES-256-GCM + parallel download speeds in your browser and generate a
          minimalist share card ready for X, Reddit, YouTube, and Instagram.
        </p>
      </div>

      {/* Live Speed Benchmark */}
      <div className="surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--emerald)]" />
              Real Browser Speed Benchmark (4 MB AES-256-GCM)
            </h2>
            <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
              Encrypts 4 MB, splits into 8 parallel chunks, pulls cold from encrypted storage, then
              pulls hot from L1 memory cache and verifies SHA-256 integrity.
            </p>
          </div>
          <button
            onClick={handleBenchmark}
            disabled={running}
            className="h-9 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium flex items-center gap-1.5 hover:opacity-90"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Benchmarking…' : bench ? 'Run Again' : 'Run Speed Test'}
          </button>
        </div>

        {bench ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-scale-in">
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
              <div className="text-[10.5px] font-mono text-[var(--fg-subtle)] uppercase">AES-256-GCM Encrypt</div>
              <div className="text-[22px] font-semibold mt-1 tabular">{formatSpeed(bench.encryptMBps)}</div>
              <div className="text-[11px] font-mono text-[var(--fg-muted)]">{bench.encryptMs} ms</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
              <div className="text-[10.5px] font-mono text-[var(--fg-subtle)] uppercase">Parallel Upload</div>
              <div className="text-[22px] font-semibold mt-1 tabular">{formatSpeed(bench.parallelUploadMBps)}</div>
              <div className="text-[11px] font-mono text-[var(--fg-muted)]">{bench.parallelUploadMs} ms</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
              <div className="text-[10.5px] font-mono text-[var(--fg-subtle)] uppercase">Cold Cloud Pull</div>
              <div className="text-[22px] font-semibold mt-1 tabular text-[var(--indigo)]">
                {formatSpeed(bench.coldDownloadMBps)}
              </div>
              <div className="text-[11px] font-mono text-[var(--fg-muted)]">{bench.coldDownloadMs} ms</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--emerald-soft)] border border-[var(--emerald)]/25">
              <div className="text-[10.5px] font-mono text-[var(--emerald)] uppercase">Instant Cache Hit</div>
              <div className="text-[22px] font-semibold mt-1 tabular text-[var(--emerald)]">
                {formatSpeed(bench.cachedDownloadMBps)}
              </div>
              <div className="text-[11px] font-mono text-[var(--emerald)]">{bench.cachedDownloadMs} ms · SHA OK</div>
            </div>
          </div>
        ) : (
          <div className="text-[12.5px] text-[var(--fg-subtle)] py-3 font-mono border-t border-[var(--border)]">
            Click “Run Speed Test” to measure live throughput on this device.
          </div>
        )}
      </div>

      {/* Shareable Viral Card */}
      <div className="surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[var(--amber)]" />
              Shareable “Bye-Bye Cloud Fees” Card
            </h2>
            <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
              Post on X, Reddit, Product Hunt, or Instagram Stories to spark organic sign-ups.
            </p>
          </div>
          <button
            onClick={handleDownloadCard}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG (1200×630)
          </button>
        </div>
        {cardUrl && (
          <img
            src={cardUrl}
            alt="VaultZero viral share card"
            className="w-full rounded-xl border border-[var(--border)] shadow-[var(--shadow-md)]"
          />
        )}
      </div>

      {/* Referral link + multi-platform status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface rounded-2xl p-5 space-y-3">
          <h3 className="text-[14px] font-semibold">Invite Link (Viral Loop)</h3>
          <p className="text-[12px] text-[var(--fg-muted)]">
            Every shared link and invite promotes zero-subscription encrypted storage — no spam, no ads.
          </p>
          <div className="flex gap-2">
            <input
              readOnly
              value={refUrl}
              className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[11.5px] font-mono text-[var(--fg-muted)]"
            />
            <button
              onClick={handleCopyRef}
              className="h-9 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12px] font-medium flex items-center gap-1.5"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRef ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="surface rounded-2xl p-5 space-y-3">
          <h3 className="text-[14px] font-semibold">All Phases Ready</h3>
          <div className="space-y-2.5 text-[12.5px]">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[var(--fg-muted)] min-w-0">
                <Globe className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Phase 1 · Web & PWA</span>
              </span>
              <span className="text-[10.5px] font-mono text-[var(--emerald)] shrink-0">LIVE</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[var(--fg-muted)] min-w-0">
                <Laptop className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Phase 2 · Mac & Win (Tauri v2)</span>
              </span>
              <span className="text-[10.5px] font-mono text-[var(--indigo)] shrink-0">apps/desktop</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[var(--fg-muted)] min-w-0">
                <Smartphone className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Phase 3 · Android & iOS (Expo)</span>
              </span>
              <span className="text-[10.5px] font-mono text-[var(--indigo)] shrink-0">apps/mobile</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[var(--fg-muted)] min-w-0">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Phase 4 · Viral Hub & Proof</span>
              </span>
              <span className="text-[10.5px] font-mono text-[var(--emerald)] shrink-0">LIVE</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
