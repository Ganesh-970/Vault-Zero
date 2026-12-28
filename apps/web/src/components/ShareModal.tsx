import React, { useState } from 'react';
import { X, Link2, Copy, Check, ShieldCheck, Clock, Lock, ExternalLink } from 'lucide-react';
import type { FileItem, ShareRecord } from '../types';
import { bufToB64, randomBytes, sha256Hex } from '../lib/crypto';
import { formatBytes } from '../lib/utils';

interface ShareModalProps {
  file: FileItem | null;
  onClose: () => void;
  onCreateShare: (record: ShareRecord) => void;
  onPreviewShare: (record: ShareRecord) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  file,
  onClose,
  onCreateShare,
  onPreviewShare,
}) => {
  const [expiry, setExpiry] = useState<'24h' | '7d' | '30d' | 'never'>('7d');
  const [password, setPassword] = useState('');
  const [maxDownloads, setMaxDownloads] = useState<string>('unlimited');
  const [created, setCreated] = useState<ShareRecord | null>(null);
  const [copied, setCopied] = useState(false);

  if (!file) return null;

  const handleGenerate = async () => {
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    const keyFragment = bufToB64(randomBytes(18)).replace(/[+/=]/g, '').slice(0, 22);
    const url = `${window.location.origin}/?s=${id}#k=${keyFragment}`;

    const expiryMap = {
      '24h': 86400_000,
      '7d': 86400_000 * 7,
      '30d': 86400_000 * 30,
      never: null,
    };

    const passwordHash = password.trim() ? await sha256Hex(password.trim()) : undefined;

    const record: ShareRecord = {
      id,
      fileId: file.id,
      fileName: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      url,
      keyFragment,
      hasPassword: Boolean(passwordHash),
      passwordHash,
      expiresAt: expiryMap[expiry] ? Date.now() + expiryMap[expiry]! : null,
      maxDownloads: maxDownloads === 'unlimited' ? null : Number(maxDownloads),
      downloads: 0,
      createdAt: Date.now(),
    };
    setCreated(record);
    onCreateShare(record);
  };

  const handleCopy = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="surface rounded-2xl w-full max-w-md shadow-[var(--shadow-md)] overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold">Encrypted Share Link</h3>
            <p className="text-[12px] text-[var(--fg-subtle)] truncate max-w-[300px]">
              {file.name} · {formatBytes(file.sizeBytes)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-[var(--emerald-soft)] border border-[var(--emerald)]/20 flex items-start gap-2.5 text-[12px]">
            <ShieldCheck className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
            <span className="text-[var(--fg-muted)] leading-relaxed">
              The decryption key lives inside the URL{' '}
              <code className="font-mono text-[var(--emerald)]">#fragment</code> — browsers never
              send it to any server.
            </span>
          </div>

          {!created ? (
            <>
              <div className="grid grid-cols-2 gap-3 items-end">
                <label className="flex flex-col gap-1.5 text-[12px]">
                  <span className="text-[var(--fg-muted)] flex items-center gap-1 leading-4">
                    <Clock className="w-3 h-3" /> Link expiry
                  </span>
                  <select
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value as '24h' | '7d' | '30d' | 'never')}
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px]"
                  >
                    <option value="24h">24 hours</option>
                    <option value="7d">7 days</option>
                    <option value="30d">30 days</option>
                    <option value="never">Never expires</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-[12px]">
                  <span className="text-[var(--fg-muted)] leading-4">Download limit</span>
                  <select
                    value={maxDownloads}
                    onChange={(e) => setMaxDownloads(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px]"
                  >
                    <option value="unlimited">Unlimited</option>
                    <option value="1">1 download</option>
                    <option value="5">5 downloads</option>
                    <option value="25">25 downloads</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5 text-[12px]">
                <span className="text-[var(--fg-muted)] flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Optional link password
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave empty for 1-click access"
                  className="w-full h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] focus:outline-none focus:border-[var(--border-strong)]"
                />
              </label>

              <button
                onClick={handleGenerate}
                className="w-full h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[13.5px] flex items-center justify-center gap-2 hover:opacity-92 transition-opacity"
              >
                <Link2 className="w-4 h-4" />
                Generate Zero-Knowledge Link
              </button>
            </>
          ) : (
            <div className="space-y-3 animate-fade-in">
              <div className="text-[12px] font-medium text-[var(--emerald)]">
                Link created & saved to Shared Links
              </div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={created.url}
                  className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[11.5px] font-mono text-[var(--fg-muted)]"
                />
                <button
                  onClick={handleCopy}
                  className="h-9 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium flex items-center gap-1.5 shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    onPreviewShare(created);
                    onClose();
                  }}
                  className="flex-1 h-9 rounded-lg border border-[var(--emerald)]/30 bg-[var(--emerald-soft)] text-[var(--emerald)] text-[12.5px] font-medium flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Preview Share Page
                </button>
                <button
                  onClick={onClose}
                  className="flex-1 h-9 rounded-lg border border-[var(--border)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
