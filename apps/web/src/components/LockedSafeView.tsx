import React, { useState } from 'react';
import {
  Lock,
  LockOpen,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { SafeMeta } from '../types';
import {
  resetSafePasswordWithMasterKey,
  setupLockedSafe,
  unlockSafeWithPassword,
  unlockSafeWithRecovery,
} from '../lib/crypto';

interface LockedSafeGateProps {
  safeMeta: SafeMeta | null;
  onSafeConfigured: (meta: SafeMeta, masterKey: CryptoKey) => void;
  onSafeUnlocked: (masterKey: CryptoKey) => void;
  onMetaUpdated: (meta: SafeMeta) => void;
}

export const LockedSafeGate: React.FC<LockedSafeGateProps> = ({
  safeMeta,
  onSafeConfigured,
  onSafeUnlocked,
  onMetaUpdated,
}) => {
  // Setup state
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pendingSetup, setPendingSetup] = useState<{
    meta: SafeMeta;
    masterKey: CryptoKey;
    recoveryWords: string[];
  } | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [copiedWords, setCopiedWords] = useState(false);

  // Unlock / Recovery state
  const [mode, setMode] = useState<'password' | 'recovery'>('password');
  const [unlockPw, setUnlockPw] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [newPasswordAfterRecover, setNewPasswordAfterRecover] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreateSafe = async () => {
    setError('');
    if (password.length < 6) {
      setError('Use at least 6 characters for your Vault Password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const created = await setupLockedSafe(password);
      setPendingSetup(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to initialize Safe');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecovery = async () => {
    if (!pendingSetup) return;
    await navigator.clipboard.writeText(pendingSetup.recoveryWords.join(' ')).catch(() => {});
    setCopiedWords(true);
    setTimeout(() => setCopiedWords(false), 1800);
  };

  const handleDownloadRecovery = () => {
    if (!pendingSetup) return;
    const content = [
      'VAULTZERO — 24-WORD RECOVERY KEY',
      '================================',
      'Keep this somewhere offline and private.',
      'Anyone with these 24 words can unlock your Locked Safe.',
      '',
      pendingSetup.recoveryWords.map((w, i) => `${String(i + 1).padStart(2, '0')}. ${w}`).join('\n'),
      '',
      `Created: ${new Date().toISOString()}`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VaultZero-Recovery-Key.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safeMeta) return;
    setError('');
    setBusy(true);
    try {
      if (mode === 'password') {
        const key = await unlockSafeWithPassword(safeMeta, unlockPw);
        onSafeUnlocked(key);
      } else {
        const key = await unlockSafeWithRecovery(safeMeta, recoveryInput);
        if (newPasswordAfterRecover.length >= 6) {
          const updatedMeta = await resetSafePasswordWithMasterKey(
            safeMeta,
            key,
            newPasswordAfterRecover
          );
          onMetaUpdated(updatedMeta);
        }
        onSafeUnlocked(key);
      }
    } catch {
      setError(
        mode === 'password'
          ? 'Incorrect Vault Password. Try again or use your 24-word Recovery Key.'
          : 'Invalid 24-word Recovery Key. Check spelling and order.'
      );
    } finally {
      setBusy(false);
    }
  };

  // Step 2 of Setup: display 24-word Recovery Key
  if (pendingSetup) {
    return (
      <div className="h-full overflow-y-auto px-6 py-10 flex items-start justify-center">
        <div className="max-w-xl w-full surface rounded-2xl p-6 sm:p-8 shadow-[var(--shadow-md)] space-y-5 animate-scale-in">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--amber-soft)] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-[var(--amber)]" />
            </div>
            <div>
              <h2 className="text-[19px] font-semibold tracking-tight">
                Save your 24-word Recovery Key
              </h2>
              <p className="text-[13px] text-[var(--fg-muted)] mt-0.5 leading-relaxed">
                This is your paper spare key. We <strong>cannot</strong> reset your Vault Password —
                if you ever forget it, these 24 words unlock your Safe.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-4 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
            {pendingSetup.recoveryWords.map((word, idx) => (
              <div
                key={`${word}-${idx}`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[12px]"
              >
                <span className="text-[var(--fg-subtle)] w-5 text-[10.5px]">{idx + 1}.</span>
                <span className="font-medium">{word}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleCopyRecovery}
              className="flex-1 h-9 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center justify-center gap-1.5"
            >
              {copiedWords ? <Check className="w-3.5 h-3.5 text-[var(--emerald)]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedWords ? 'Copied 24 words' : 'Copy all words'}
            </button>
            <button
              onClick={handleDownloadRecovery}
              className="flex-1 h-9 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download .txt backup
            </button>
          </div>

          <label className="flex items-start gap-2.5 text-[12.5px] text-[var(--fg-muted)] cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={savedConfirmed}
              onChange={(e) => setSavedConfirmed(e.target.checked)}
              className="mt-0.5 accent-emerald-500"
            />
            <span>I saved my 24-word Recovery Key somewhere safe. I understand VaultZero cannot read or recover my Safe without it.</span>
          </label>

          <button
            disabled={!savedConfirmed}
            onClick={() => onSafeConfigured(pendingSetup.meta, pendingSetup.masterKey)}
            className="w-full h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[13.5px] flex items-center justify-center gap-2 hover:opacity-90"
          >
            <LockOpen className="w-4 h-4" />
            Finish Setup & Open Locked Safe
          </button>
        </div>
      </div>
    );
  }

  // First-time setup screen
  if (!safeMeta?.configured) {
    return (
      <div className="h-full overflow-y-auto px-6 py-10 flex items-center justify-center">
        <div className="max-w-md w-full surface rounded-2xl p-7 shadow-[var(--shadow-md)] space-y-5 animate-fade-in">
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-[var(--indigo-soft)] mx-auto mb-3 flex items-center justify-center">
              <Lock className="w-6 h-6 text-[var(--indigo)]" />
            </div>
            <h2 className="text-[20px] font-semibold tracking-tight">Activate Locked Safe</h2>
            <p className="text-[13px] text-[var(--fg-muted)] mt-1.5 leading-relaxed">
              Your normal files open smoothly with your email account. Put extra-private IDs,
              documents, and photos here — locked with <strong>only your password</strong>.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] space-y-1.5 text-[12px] text-[var(--fg-muted)]">
            <div className="flex items-center gap-2 text-[var(--fg)] font-medium">
              <ShieldCheck className="w-4 h-4 text-[var(--emerald)]" />
              How Safe security works
            </div>
            <p>• Protected with <strong>Argon2id (WASM) + AES-256-GCM</strong> — GPU brute-force resistant.</p>
            <p>• Even we (and Google/cloud hosts) cannot read Safe files or filenames.</p>
            <p>• You get a <strong>24-word Recovery Key</strong> as your personal spare key.</p>
            <p>• Decrypted Safe files are never cached on disk when locked.</p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="Create a Vault Password (min 6 chars)"
                className="w-full h-10 px-3.5 pr-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px] focus:outline-none focus:border-[var(--indigo)]"
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <input
              type={showPw ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError('');
              }}
              placeholder="Confirm Vault Password"
              className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px] focus:outline-none focus:border-[var(--indigo)]"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-[12px] text-[var(--rose)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </div>
          )}

          <button
            disabled={busy}
            onClick={handleCreateSafe}
            className="w-full h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[13.5px] hover:opacity-90"
          >
            {busy ? 'Generating AES-256 Master Key…' : 'Create Locked Safe & 24-Word Key'}
          </button>
        </div>
      </div>
    );
  }

  // Unlock / Recover screen
  return (
    <div className="h-full overflow-y-auto px-6 py-10 flex items-center justify-center">
      <form
        onSubmit={handleUnlock}
        className="max-w-md w-full surface rounded-2xl p-7 shadow-[var(--shadow-md)] space-y-5 animate-fade-in"
      >
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl bg-[var(--indigo-soft)] mx-auto mb-3 flex items-center justify-center">
            <Lock className="w-6 h-6 text-[var(--indigo)]" />
          </div>
          <h2 className="text-[20px] font-semibold tracking-tight">Locked Safe</h2>
          <p className="text-[13px] text-[var(--fg-muted)] mt-1">
            Enter your Vault Password or 24-word Recovery Key to decrypt locally.
          </p>
        </div>

        <div className="flex p-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)]">
          <button
            type="button"
            onClick={() => {
              setMode('password');
              setError('');
            }}
            className={`flex-1 h-8 rounded-md text-[12px] font-medium transition-colors ${
              mode === 'password' ? 'bg-[var(--bg-elevated)] text-[var(--fg)]' : 'text-[var(--fg-subtle)]'
            }`}
          >
            Vault Password
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('recovery');
              setError('');
            }}
            className={`flex-1 h-8 rounded-md text-[12px] font-medium transition-colors ${
              mode === 'recovery' ? 'bg-[var(--bg-elevated)] text-[var(--fg)]' : 'text-[var(--fg-subtle)]'
            }`}
          >
            24-Word Recovery Key
          </button>
        </div>

        {mode === 'password' ? (
          <input
            type="password"
            autoFocus
            value={unlockPw}
            onChange={(e) => {
              setUnlockPw(e.target.value);
              setError('');
            }}
            placeholder="Enter Vault Password"
            className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px] focus:outline-none focus:border-[var(--indigo)]"
          />
        ) : (
          <div className="space-y-3">
            <textarea
              rows={4}
              value={recoveryInput}
              onChange={(e) => {
                setRecoveryInput(e.target.value);
                setError('');
              }}
              placeholder="Paste all 24 words separated by spaces…"
              className="w-full p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[12px] focus:outline-none focus:border-[var(--indigo)]"
            />
            <input
              type="password"
              value={newPasswordAfterRecover}
              onChange={(e) => setNewPasswordAfterRecover(e.target.value)}
              placeholder="Optional: set a new Vault Password (min 6 chars)"
              className="w-full h-9.5 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] focus:outline-none focus:border-[var(--indigo)]"
            />
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 text-[12px] text-[var(--rose)]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[13.5px] flex items-center justify-center gap-2 hover:opacity-90"
        >
          <LockOpen className="w-4 h-4" />
          {busy ? 'Deriving key (Argon2id WASM)…' : mode === 'password' ? 'Unlock Safe' : 'Recover & Unlock'}
        </button>
      </form>
    </div>
  );
};
