import React, { useEffect, useState } from 'react';
import { ShieldCheck, Download, Lock, ArrowRight, Zap, AlertTriangle } from 'lucide-react';
import type { FileItem, ShareRecord } from '../types';
import { downloadAndDecryptFile } from '../lib/cloudEngine';
import { sha256Hex } from '../lib/crypto';
import { formatBytes, formatSpeed, triggerBrowserDownload } from '../lib/utils';

interface ShareRecipientViewProps {
  userId: string;
  share: ShareRecord;
  file: FileItem | undefined;
  cryptoKey: CryptoKey | null;
  onExit: () => void;
  onDownloaded: (shareId: string) => void;
}

export const ShareRecipientView: React.FC<ShareRecipientViewProps> = ({
  userId,
  share,
  file,
  cryptoKey,
  onExit,
  onDownloaded,
}) => {
  const [pwInput, setPwInput] = useState('');
  const [unlocked, setUnlocked] = useState(!share.hasPassword);
  const [pwError, setPwError] = useState('');
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<{ speedMBps: number; latencyMs: number } | null>(null);
  const [error, setError] = useState('');

  const expired = Boolean(share.expiresAt && Date.now() > share.expiresAt);
  const limitReached = Boolean(share.maxDownloads && share.downloads >= share.maxDownloads);

  useEffect(() => {
    if (!unlocked || expired || limitReached || !file || !cryptoKey) return;
    let active = true;
    (async () => {
      try {
        const res = await downloadAndDecryptFile({ userId, item: file, key: cryptoKey });
        if (!active) return;
        setBytes(res.bytes);
        setMetrics({ speedMBps: res.speedMBps, latencyMs: res.latencyMs });
        const blob = new Blob([res.bytes as BlobPart], { type: file.mimeType });
        setPreviewUrl(URL.createObjectURL(blob));
      } catch {
        if (active) setError('Could not decrypt shared file.');
      }
    })();
    return () => {
      active = false;
      setPreviewUrl((p) => {
        if (p) URL.revokeObjectURL(p);
        return null;
      });
    };
  }, [unlocked, expired, limitReached, file, cryptoKey]);

  const checkPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const hash = await sha256Hex(pwInput);
    if (share.passwordHash && hash !== share.passwordHash) {
      setPwError('Incorrect link password.');
      return;
    }
    setUnlocked(true);
    setPwError('');
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--fg)] flex flex-col justify-between px-6 py-8">
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between">
        <button onClick={onExit} className="flex items-center gap-2 text-[14px] font-semibold">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--emerald)]" />
          VaultZero
        </button>
        <span className="text-[11px] font-mono text-[var(--emerald)] bg-[var(--emerald-soft)] px-2.5 py-1 rounded-full flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          END-TO-END ENCRYPTED
        </span>
      </header>

      <main className="max-w-xl w-full mx-auto my-auto py-8 animate-scale-in">
        <div className="surface rounded-2xl p-6 shadow-[var(--shadow-md)] space-y-5">
          {expired || limitReached || !file ? (
            <div className="text-center space-y-2 py-6">
              <AlertTriangle className="w-8 h-8 mx-auto text-[var(--amber)]" />
              <h1 className="text-[18px] font-semibold">
                {expired ? 'This link expired' : limitReached ? 'Download limit reached' : 'File unavailable'}
              </h1>
              <p className="text-[13px] text-[var(--fg-muted)]">
                Ask the sender to generate a fresh encrypted share link.
              </p>
            </div>
          ) : !unlocked ? (
            <form onSubmit={checkPassword} className="space-y-4 text-center py-2">
              <Lock className="w-8 h-8 mx-auto text-[var(--indigo)]" />
              <div>
                <h1 className="text-[18px] font-semibold">Password-protected file</h1>
                <p className="text-[12.5px] text-[var(--fg-muted)] mt-1">{share.fileName} · {formatBytes(share.sizeBytes)}</p>
              </div>
              <input
                type="password"
                autoFocus
                value={pwInput}
                onChange={(e) => {
                  setPwInput(e.target.value);
                  setPwError('');
                }}
                placeholder="Enter link password"
                className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px]"
              />
              {pwError && <p className="text-[12px] text-[var(--rose)]">{pwError}</p>}
              <button className="w-full h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[13.5px]">
                Decrypt & Open
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[18px] font-semibold truncate">{share.fileName}</h1>
                  <div className="text-[12px] text-[var(--fg-muted)] mt-0.5 flex flex-wrap items-center gap-2 font-mono">
                    <span>{formatBytes(share.sizeBytes)}</span>
                    {metrics && (
                      <span className="text-[var(--emerald)] flex items-center gap-1">
                        <Zap className="w-3 h-3" /> {metrics.latencyMs} ms ({formatSpeed(metrics.speedMBps)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {error ? (
                <div className="text-[13px] text-[var(--rose)]">{error}</div>
              ) : previewUrl && file.mimeType.startsWith('image/') ? (
                <img src={previewUrl} alt={share.fileName} className="w-full max-h-72 object-contain rounded-xl bg-[var(--bg)] border border-[var(--border)]" />
              ) : previewUrl && file.mimeType.startsWith('video/') ? (
                <video src={previewUrl} controls className="w-full max-h-72 rounded-xl bg-black" />
              ) : (
                <div className="p-6 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-center text-[12.5px] font-mono text-[var(--fg-muted)]">
                  Decrypted in your browser using <span className="text-[var(--emerald)]">#k={share.keyFragment.slice(0, 8)}…</span>
                </div>
              )}

              <button
                disabled={!bytes}
                onClick={() => {
                  if (!bytes) return;
                  triggerBrowserDownload(bytes, share.fileName, file.mimeType);
                  onDownloaded(share.id);
                }}
                className="w-full h-10.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2 hover:opacity-90"
              >
                <Download className="w-4 h-4" />
                Download Now (Instant)
              </button>
            </>
          )}
        </div>

        {/* Viral growth banner */}
        <div className="mt-4 surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[13px] font-semibold">Sent securely with VaultZero</div>
            <div className="text-[11.5px] text-[var(--fg-muted)]">
              Combine 42 GB+ of free encrypted clouds · ₹0 subscription forever.
            </div>
          </div>
          <button
            onClick={onExit}
            className="h-8.5 px-3.5 rounded-lg bg-[var(--emerald-soft)] text-[var(--emerald)] text-[12px] font-semibold flex items-center gap-1"
          >
            Claim free vault <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </main>

      <footer className="max-w-4xl w-full mx-auto text-center text-[11px] text-[var(--fg-subtle)]">
        Decryption key stayed strictly inside the URL #fragment · never transmitted to any server.
      </footer>
    </div>
  );
};
