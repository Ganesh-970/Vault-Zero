import React from 'react';
import { ArrowUpRight, ArrowDownLeft, CheckCircle2, Zap, X } from 'lucide-react';
import type { TransferJob } from '../types';
import { formatBytes, formatSpeed } from '../lib/utils';

interface UploadToastProps {
  jobs: TransferJob[];
  onDismiss: (id: string) => void;
  onClearDone: () => void;
}

export const UploadToast: React.FC<UploadToastProps> = ({ jobs, onDismiss, onClearDone }) => {
  if (jobs.length === 0) return null;

  const activeCount = jobs.filter((j) => j.status === 'active').length;

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[330px] max-w-[calc(100vw-2rem)] surface rounded-2xl shadow-[var(--shadow-md)] overflow-hidden animate-scale-in">
      <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
        <div className="text-[12px] font-medium flex items-center gap-2">
          <Zap className="w-3.5 h-3.5 text-[var(--emerald)]" />
          {activeCount > 0
            ? `Streaming ${activeCount} transfer${activeCount > 1 ? 's' : ''} in parallel`
            : `${jobs.length} transfer${jobs.length > 1 ? 's' : ''} complete`}
        </div>
        <button
          onClick={onClearDone}
          className="text-[11px] text-[var(--fg-subtle)] hover:text-[var(--fg)] transition-colors"
        >
          Clear
        </button>
      </div>

      <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border)]">
        {jobs.map((job) => (
          <div key={job.id} className="px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {job.status === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" />
                ) : job.direction === 'upload' ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--indigo)] shrink-0" />
                ) : (
                  <ArrowDownLeft className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" />
                )}
                <span className="text-[12.5px] font-medium truncate">{job.name}</span>
              </div>
              <button
                onClick={() => onDismiss(job.id)}
                className="text-[var(--fg-subtle)] hover:text-[var(--fg)] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-1 w-full rounded-full bg-[var(--bg-active)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${job.progress}%`,
                  backgroundColor: job.cacheHit ? '#10B981' : job.inSafe ? '#818CF8' : '#10B981',
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[10.5px] font-mono text-[var(--fg-subtle)] tabular">
              <span>
                {job.cacheHit
                  ? `⚡ CACHE HIT · ${job.latencyMs} ms`
                  : `${formatBytes(job.bytesDone)} / ${formatBytes(job.bytesTotal)} · ${job.chunksDone}/${job.chunksTotal} chunks`}
              </span>
              <span className="text-[var(--emerald)] font-medium">
                {formatSpeed(job.speedMBps)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
