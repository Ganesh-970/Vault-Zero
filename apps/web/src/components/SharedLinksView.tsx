import React, { useState } from 'react';
import { Link2, Copy, Check, Trash2, Lock, Clock, ExternalLink } from 'lucide-react';
import type { ShareRecord } from '../types';
import { formatBytes, formatDate } from '../lib/utils';

interface SharedLinksViewProps {
  shares: ShareRecord[];
  onRevoke: (id: string) => void;
  onPreview: (share: ShareRecord) => void;
}

export const SharedLinksView: React.FC<SharedLinksViewProps> = ({ shares, onRevoke, onPreview }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (s: ShareRecord) => {
    await navigator.clipboard.writeText(s.url).catch(() => {});
    setCopiedId(s.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 max-w-4xl space-y-5 animate-fade-in">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">Shared Links</h1>
        <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">
          Zero-knowledge links where decryption keys stay strictly inside the URL{' '}
          <code className="font-mono">#fragment</code>. Preview or revoke any link in one click.
        </p>
      </div>

      {shares.length === 0 ? (
        <div className="surface rounded-2xl p-12 text-center space-y-2">
          <Link2 className="w-7 h-7 mx-auto text-[var(--fg-subtle)]" />
          <div className="text-[14px] font-medium">No active share links</div>
          <p className="text-[12.5px] text-[var(--fg-muted)]">
            Click the Share icon on any file to create an encrypted, expiring link.
          </p>
        </div>
      ) : (
        <div className="surface rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
          {shares.map((s) => (
            <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-medium truncate">{s.fileName}</span>
                  {s.hasPassword && <Lock className="w-3 h-3 text-[var(--indigo)] shrink-0" />}
                </div>
                <div className="text-[11px] font-mono text-[var(--fg-subtle)] truncate mt-0.5">
                  {s.url}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--fg-muted)] mt-1 tabular">
                  <span>{formatBytes(s.sizeBytes)}</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {s.expiresAt ? `Expires ${formatDate(s.expiresAt)}` : 'Never expires'}
                  </span>
                  <span>
                    {s.maxDownloads ? `${s.downloads}/${s.maxDownloads} downloads` : 'Unlimited'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onPreview(s)}
                  className="h-8 px-2.5 rounded-lg border border-[var(--emerald)]/25 bg-[var(--emerald-soft)] text-[var(--emerald)] text-[12px] font-medium flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" /> Preview
                </button>
                <button
                  onClick={() => handleCopy(s)}
                  className="h-8 px-3 rounded-lg border border-[var(--border)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5"
                >
                  {copiedId === s.id ? <Check className="w-3.5 h-3.5 text-[var(--emerald)]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === s.id ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => onRevoke(s.id)}
                  className="h-8 px-2.5 rounded-lg text-[var(--rose)] hover:bg-[var(--rose-soft)] text-[12px] font-medium flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Revoke
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
