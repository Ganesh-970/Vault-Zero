import React from 'react';
import {
  HardDrive,
  Image as ImageIcon,
  Film,
  FileText,
  Lock,
  LockOpen,
  Cloud,
  Smartphone,
  Share2,
  Trash2,
  Sparkles,
  Plus,
  LogOut,
  Sun,
  Moon,
  Wrench,
  Radio,
  Keyboard,
} from 'lucide-react';
import type { CloudAccount, NavSection, UserProfile } from '../types';
import { formatBytes } from '../lib/utils';

interface SidebarProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  user: UserProfile;
  onSignOut: () => void;
  cloudAccounts: CloudAccount[];
  safeUnlocked: boolean;
  safeConfigured: boolean;
  autoSyncEnabled: boolean;
  usedTotalBytes: number;
  trashCount: number;
  shareCount: number;
  dark: boolean;
  onToggleTheme: () => void;
  onUploadClick: () => void;
  onOpenShortcuts: () => void;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onNavigate,
  user,
  onSignOut,
  cloudAccounts,
  safeUnlocked,
  safeConfigured,
  autoSyncEnabled,
  usedTotalBytes,
  trashCount,
  shareCount,
  dark,
  onToggleTheme,
  onUploadClick,
  onOpenShortcuts,
  onCloseMobile,
}) => {
  const connected = cloudAccounts.filter((c) => c.connected);
  const totalQuotaBytes = connected.reduce((sum, c) => sum + c.quotaBytes, 0);
  const usedPct = totalQuotaBytes > 0 ? Math.min(100, Math.max(0.5, (usedTotalBytes / totalQuotaBytes) * 100)) : 0;

  const navClick = (section: NavSection) => {
    onNavigate(section);
    onCloseMobile?.();
  };

  const itemClass = (section: NavSection) =>
    `w-full flex items-center justify-between gap-2.5 px-2.5 h-8 rounded-lg text-[13px] font-medium transition-colors ${
      active === section
        ? 'bg-[var(--bg-active)] text-[var(--fg)]'
        : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)]'
    }`;

  return (
    <aside className="w-[244px] shrink-0 h-full bg-[var(--bg-elevated)] border-r border-[var(--border)] flex flex-col select-none">
      <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border)]">
        <button onClick={() => navClick('drive')} className="flex items-center gap-2.5 text-left">
          <div className="w-7 h-7 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <path
                d="M5 6.5L12 19L19 6.5"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="7" r="2.2" fill="#10B981" />
            </svg>
          </div>
          <div>
            <div className="text-[13.5px] font-semibold leading-none tracking-tight">VaultZero</div>
            <div className="text-[10px] font-mono text-[var(--emerald)] mt-0.5 leading-none">
              ₹0 · ENCRYPTED
            </div>
          </div>
        </button>
        <div className="flex items-center gap-0.5">
          <button
            onClick={onOpenShortcuts}
            title="Keyboard shortcuts (?)"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleTheme}
            title={dark ? 'Switch to Light mode' : 'Switch to Dark mode'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="p-3">
        <button
          onClick={() => {
            onUploadClick();
            onCloseMobile?.();
          }}
          className="w-full h-9 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[13px] font-medium flex items-center justify-center gap-1.5 hover:opacity-92 transition-opacity shadow-[var(--shadow-sm)]"
        >
          <Plus className="w-4 h-4" />
          Upload files
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 space-y-4 pb-3">
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Library
          </div>
          <button onClick={() => navClick('drive')} className={itemClass('drive')}>
            <span className="flex items-center gap-2.5"><HardDrive className="w-4 h-4 opacity-80" /> All Files</span>
          </button>
          <button onClick={() => navClick('photos')} className={itemClass('photos')}>
            <span className="flex items-center gap-2.5"><ImageIcon className="w-4 h-4 opacity-80" /> Photos</span>
          </button>
          <button onClick={() => navClick('videos')} className={itemClass('videos')}>
            <span className="flex items-center gap-2.5"><Film className="w-4 h-4 opacity-80" /> Videos</span>
          </button>
          <button onClick={() => navClick('documents')} className={itemClass('documents')}>
            <span className="flex items-center gap-2.5"><FileText className="w-4 h-4 opacity-80" /> Documents</span>
          </button>
        </div>

        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Security & Sync
          </div>
          <button onClick={() => navClick('safe')} className={itemClass('safe')}>
            <span className="flex items-center gap-2.5">
              {safeUnlocked ? <LockOpen className="w-4 h-4 text-[var(--emerald)]" /> : <Lock className="w-4 h-4 text-[var(--indigo)]" />}
              Locked Safe
            </span>
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${safeUnlocked ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]' : safeConfigured ? 'bg-[var(--indigo-soft)] text-[var(--indigo)]' : 'text-[var(--fg-subtle)]'}`}>
              {safeUnlocked ? 'OPEN' : safeConfigured ? 'LOCKED' : 'NEW'}
            </span>
          </button>
          <button onClick={() => navClick('clouds')} className={itemClass('clouds')}>
            <span className="flex items-center gap-2.5"><Cloud className="w-4 h-4 opacity-80" /> Cloud Pool</span>
            <span className="text-[11px] font-mono text-[var(--fg-subtle)] tabular">{connected.length}</span>
          </button>
          <button onClick={() => navClick('autosync')} className={itemClass('autosync')}>
            <span className="flex items-center gap-2.5"><Smartphone className="w-4 h-4 opacity-80" /> Mobile Auto-Sync</span>
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${autoSyncEnabled ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]' : 'bg-[var(--bg-subtle)] text-[var(--fg-subtle)]'}`}>
              {autoSyncEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Power Tools
          </div>
          <button onClick={() => navClick('vaultdrop')} className={itemClass('vaultdrop')}>
            <span className="flex items-center gap-2.5"><Radio className="w-4 h-4 text-[var(--emerald)]" /> VaultDrop P2P</span>
            <span className="text-[10px] font-mono text-[var(--emerald)]">LAN</span>
          </button>
          <button onClick={() => navClick('tools')} className={itemClass('tools')}>
            <span className="flex items-center gap-2.5"><Wrench className="w-4 h-4 opacity-80" /> Tools & Backup</span>
          </button>
          <button onClick={() => navClick('shared')} className={itemClass('shared')}>
            <span className="flex items-center gap-2.5"><Share2 className="w-4 h-4 opacity-80" /> Shared Links</span>
            {shareCount > 0 && <span className="text-[11px] font-mono text-[var(--fg-subtle)] tabular">{shareCount}</span>}
          </button>
          <button onClick={() => navClick('viral')} className={itemClass('viral')}>
            <span className="flex items-center gap-2.5"><Sparkles className="w-4 h-4 text-[var(--amber)]" /> Speed & Viral Hub</span>
          </button>
          <button onClick={() => navClick('trash')} className={itemClass('trash')}>
            <span className="flex items-center gap-2.5"><Trash2 className="w-4 h-4 opacity-80" /> Trash</span>
            {trashCount > 0 && <span className="text-[11px] font-mono text-[var(--fg-subtle)] tabular">{trashCount}</span>}
          </button>
        </div>
      </nav>

      <div className="px-3 pb-3">
        <button
          onClick={() => navClick('clouds')}
          className="w-full text-left p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors"
        >
          <div className="flex items-center justify-between text-[11.5px] mb-1.5">
            <span className="font-medium">Unified Free Pool</span>
            <span className="font-mono text-[var(--emerald)]">₹0</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bg-active)] overflow-hidden mb-2 flex">
            {connected.map((acc) => {
              const share = totalQuotaBytes > 0 ? (acc.quotaBytes / totalQuotaBytes) * 100 : 0;
              const segWidth = Math.max(share > 0 ? 4 : 0, (usedPct * share) / 100);
              return (
                <div
                  key={acc.id}
                  style={{ width: `${Math.max(usedPct > 0 ? segWidth : 0, 0)}%`, backgroundColor: acc.color }}
                  className="h-full"
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--fg-subtle)] tabular">
            <span>{formatBytes(usedTotalBytes)} used</span>
            <span className="font-mono">{formatBytes(totalQuotaBytes, 0)} free</span>
          </div>
        </button>
      </div>

      <div className="p-2.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7.5 h-7.5 rounded-full bg-[var(--bg-active)] border border-[var(--border-strong)] text-[11px] font-semibold flex items-center justify-center shrink-0">
            {user.avatarInitials}
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium truncate leading-tight">{user.name}</div>
            <div className="text-[10.5px] text-[var(--fg-subtle)] truncate leading-tight">{user.email}</div>
          </div>
        </div>
        <button
          onClick={onSignOut}
          title="Sign out"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)] transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
