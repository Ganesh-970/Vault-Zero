import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Share2,
  ShieldCheck,
  Zap,
  Lock,
  Trash2,
  Eye,
  Binary,
  Cloud,
  RefreshCw,
} from 'lucide-react';
import type { CloudAccount, FileItem } from '../types';
import { downloadAndDecryptFile, inspectRawCiphertextHex, PROVIDER_META } from '../lib/cloudEngine';
import { formatBytes, formatDate, formatSpeed, triggerBrowserDownload } from '../lib/utils';

interface PreviewModalProps {
  userId: string;
  file: FileItem | null;
  cryptoKey: CryptoKey | null;
  cloudAccounts: CloudAccount[];
  googleAccessToken?: string;
  onClose: () => void;
  onShare: (file: FileItem) => void;
  onTrash: (file: FileItem) => void;
  onMoveToSafe?: (file: FileItem) => void;
  onStatsUpdate?: (fileId: string, speedMBps: number, latencyMs: number) => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  userId,
  file,
  cryptoKey,
  cloudAccounts,
  googleAccessToken,
  onClose,
  onShare,
  onTrash,
  onMoveToSafe,
  onStatsUpdate,
}) => {
  const [tab, setTab] = useState<'preview' | 'privacy'>('preview');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [rawBytes, setRawBytes] = useState<Uint8Array | null>(null);
  const [cipherHex, setCipherHex] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<{ latencyMs: number; speedMBps: number; cacheHit: boolean } | null>(null);

  const loadFile = async (bypassCache = false) => {
    if (!file || !cryptoKey) return;
    setLoading(true);
    setError(null);
    try {
      const [res, hex] = await Promise.all([
        downloadAndDecryptFile({
          userId,
          item: file,
          key: cryptoKey,
          bypassCache,
          googleAccessToken,
        }),
        inspectRawCiphertextHex(userId, file.id, 192),
      ]);
      setRawBytes(res.bytes);
      setCipherHex(hex);
      setMetrics({ latencyMs: res.latencyMs, speedMBps: res.speedMBps, cacheHit: res.cacheHit });
      onStatsUpdate?.(file.id, res.speedMBps, res.latencyMs);

      if (
        file.mimeType.startsWith('text/') ||
        file.mimeType.includes('json') ||
        file.name.endsWith('.md') ||
        file.name.endsWith('.csv') ||
        file.name.endsWith('.json') ||
        file.name.endsWith('.txt')
      ) {
        setTextContent(new TextDecoder().decode(res.bytes.subarray(0, 64_000)));
        setObjectUrl(null);
      } else {
        setTextContent(null);
        const blob = new Blob([res.bytes as BlobPart], { type: file.mimeType || 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        setObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to decrypt file');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setTab('preview');
    setMetrics(null);
    setObjectUrl(null);
    setTextContent(null);
    if (file && cryptoKey) {
      loadFile(false);
    }
    return () => {
      setObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.id, userId]);

  if (!file) return null;

  const isImage = file.category === 'photo' || file.mimeType.startsWith('image/');
  const isVideo = file.category === 'video' || file.mimeType.startsWith('video/');
  const isAudio = file.category === 'audio' || file.mimeType.startsWith('audio/');
  const isPdf = file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  const cloudCounts = file.chunks.reduce<Record<string, number>>((acc, c) => {
    const label = cloudAccounts.find((a) => a.id === c.cloudAccountId)?.label || PROVIDER_META[c.provider].name;
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="surface rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-[var(--shadow-md)] overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[14.5px] font-semibold truncate max-w-[320px]">{file.name}</span>
              {file.inSafe && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--indigo-soft)] text-[var(--indigo)]">
                  SAFE
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 text-[11.5px] text-[var(--fg-subtle)] mt-0.5 tabular">
              <span className="font-mono">{formatBytes(file.sizeBytes)}</span>
              <span>·</span>
              <span>{file.chunkCount} encrypted chunk{file.chunkCount > 1 ? 's' : ''}</span>
              {metrics && (
                <>
                  <span>·</span>
                  <span className="text-[var(--emerald)] font-mono inline-flex items-center gap-1">
                    <Zap className="w-3 h-3" />
                    {metrics.cacheHit ? 'CACHE HIT' : 'PARALLEL PULL'} · {metrics.latencyMs} ms ({formatSpeed(metrics.speedMBps)})
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center p-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] mr-1">
              <button
                onClick={() => setTab('preview')}
                className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium flex items-center gap-1 transition-colors ${
                  tab === 'preview' ? 'bg-[var(--bg-elevated)] text-[var(--fg)]' : 'text-[var(--fg-subtle)]'
                }`}
              >
                <Eye className="w-3 h-3" /> Preview
              </button>
              <button
                onClick={() => setTab('privacy')}
                className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium flex items-center gap-1 transition-colors ${
                  tab === 'privacy' ? 'bg-[var(--bg-elevated)] text-[var(--emerald)]' : 'text-[var(--fg-subtle)]'
                }`}
              >
                <Binary className="w-3 h-3" /> Proof of Privacy
              </button>
            </div>

            <button
              onClick={() => loadFile(true)}
              title="Re-pull directly from encrypted cloud chunks (bypass instant cache)"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => onShare(file)}
              className="h-8 px-2.5 rounded-lg border border-[var(--border)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              onClick={() => {
                if (rawBytes) triggerBrowserDownload(rawBytes, file.name, file.mimeType);
              }}
              disabled={!rawBytes}
              className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12px] font-medium flex items-center gap-1.5 hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto bg-[var(--bg)] min-h-[340px] flex items-center justify-center p-5">
          {loading && !rawBytes ? (
            <div className="text-center space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[var(--emerald)]" />
              <div className="text-[13px] text-[var(--fg-muted)]">Decrypting parallel chunks locally…</div>
            </div>
          ) : error ? (
            <div className="text-center text-[var(--rose)] text-[13px]">{error}</div>
          ) : tab === 'privacy' ? (
            <div className="w-full max-w-2xl space-y-4 self-start animate-fade-in">
              <div className="p-4 rounded-xl bg-[var(--emerald-soft)] border border-[var(--emerald)]/25 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[var(--emerald)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[13.5px] font-semibold text-[var(--emerald)]">
                    What cloud providers actually see
                  </div>
                  <p className="text-[12.5px] text-[var(--fg-muted)] mt-1 leading-relaxed">
                    Before leaving your device, this file was encrypted with{' '}
                    <strong className="text-[var(--fg)]">AES-256-GCM</strong>. Even if Google,
                    Microsoft, or Cloudflare inspect their servers, they only see the random
                    hexadecimal ciphertext below.
                  </p>
                </div>
              </div>

              <div className="surface rounded-xl p-4">
                <div className="text-[11px] font-mono uppercase text-[var(--fg-subtle)] mb-2">
                  Raw Encrypted Chunk #0 (Stored in Cloud Pool)
                </div>
                <pre className="font-mono text-[11px] leading-relaxed text-[var(--emerald)] break-all whitespace-pre-wrap bg-[var(--bg)] p-3 rounded-lg border border-[var(--border)]">
                  {cipherHex || 'Loading ciphertext…'}
                </pre>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="surface rounded-xl p-4 space-y-1.5">
                  <div className="text-[11px] font-mono uppercase text-[var(--fg-subtle)]">
                    SHA-256 Integrity Checksum
                  </div>
                  <div className="font-mono text-[11px] break-all text-[var(--fg-muted)]">
                    {file.sha256}
                  </div>
                </div>
                <div className="surface rounded-xl p-4 space-y-1.5">
                  <div className="text-[11px] font-mono uppercase text-[var(--fg-subtle)] flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5" /> Distributed Across
                  </div>
                  <div className="space-y-1">
                    {Object.entries(cloudCounts).map(([label, count]) => (
                      <div key={label} className="flex items-center justify-between text-[12px]">
                        <span>{label}</span>
                        <span className="font-mono text-[var(--fg-subtle)]">
                          {count} chunk{count > 1 ? 's' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : isImage && objectUrl ? (
            <img
              src={objectUrl}
              alt={file.name}
              className="max-h-[64vh] max-w-full rounded-xl object-contain shadow-[var(--shadow-md)]"
            />
          ) : isVideo && objectUrl ? (
            <video src={objectUrl} controls className="max-h-[64vh] max-w-full rounded-xl shadow-[var(--shadow-md)]" />
          ) : isAudio && objectUrl ? (
            <div className="surface rounded-2xl p-8 w-full max-w-md text-center space-y-4">
              <div className="text-[14px] font-medium">{file.name}</div>
              <audio src={objectUrl} controls className="w-full" />
              <div className="text-[11.5px] font-mono text-[var(--fg-subtle)]">
                Decrypted in memory · Zero disk leak
              </div>
            </div>
          ) : isPdf && objectUrl ? (
            <iframe src={objectUrl} title={file.name} className="w-full h-[64vh] rounded-xl border border-[var(--border)] bg-white" />
          ) : textContent !== null ? (
            <pre className="w-full max-h-[64vh] overflow-auto surface rounded-xl p-5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-[var(--fg)] self-start">
              {textContent}
            </pre>
          ) : (
            <div className="text-center space-y-3 py-10">
              <div className="text-[14px] font-medium">Binary file ready for instant download</div>
              <div className="text-[12.5px] text-[var(--fg-muted)] font-mono">
                {file.mimeType} · {formatBytes(file.sizeBytes)}
              </div>
            </div>
          )}
        </div>

        {/* Footer metadata bar */}
        <div className="px-5 py-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--fg-subtle)]">
          <span>Uploaded {formatDate(file.createdAt)} · AES-256-GCM authenticated</span>
          <div className="flex items-center gap-3">
            {onMoveToSafe && !file.inSafe && (
              <button
                onClick={() => {
                  onMoveToSafe(file);
                  onClose();
                }}
                className="flex items-center gap-1 text-[var(--indigo)] hover:underline font-medium"
              >
                <Lock className="w-3 h-3" /> Move to Locked Safe
              </button>
            )}
            <button
              onClick={() => {
                onTrash(file);
                onClose();
              }}
              className="flex items-center gap-1 text-[var(--rose)] hover:underline font-medium"
            >
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
