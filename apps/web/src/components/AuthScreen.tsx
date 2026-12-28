import React, { useEffect, useState } from 'react';
import { ShieldCheck, Zap, Cloud, ArrowRight, KeyRound, Lock, Download, Calculator, Play, X, Heart } from 'lucide-react';
import type { UserProfile } from '../types';

interface AuthScreenProps {
  onSignIn: (user: UserProfile) => void;
}

const PLANS = [
  { label: '100 GB', inrPerMonth: 130, usdPerMonth: 1.99, provider: 'Google One' },
  { label: '200 GB', inrPerMonth: 210, usdPerMonth: 2.99, provider: 'iCloud+ / Google One' },
  { label: '2 TB', inrPerMonth: 650, usdPerMonth: 9.99, provider: 'Google One / Dropbox' },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSignIn }) => {
  const [showOAuthConfig, setShowOAuthConfig] = useState(false);
  const [clientId, setClientId] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [error, setError] = useState('');
  const [planIdx, setPlanIdx] = useState(0);
  const [showPromo, setShowPromo] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Event & { prompt: () => Promise<void> } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const plan = PLANS[planIdx];
  const fiveYearINR = plan.inrPerMonth * 12 * 5;
  const fiveYearUSD = Math.round(plan.usdPerMonth * 12 * 5);

  const handleDemoGoogleSignIn = () => {
    const email = customEmail.trim() || 'alex.rivera@gmail.com';
    const localPart = email.split('@')[0].replace(/[._-]/g, ' ');
    const name =
      localPart
        .split(' ')
        .filter(Boolean)
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(' ') || 'Vault User';
    const initials = name
      .split(' ')
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();

    onSignIn({
      id: `usr_${Date.now()}`,
      name,
      email,
      avatarInitials: initials,
      mode: 'demo',
      signedInAt: Date.now(),
    });
  };

  const handleRealGoogleOAuth = () => {
    const id = clientId.trim();
    if (!id || !id.includes('.apps.googleusercontent.com')) {
      setError('Enter a valid Google OAuth Client ID ending in .apps.googleusercontent.com');
      return;
    }
    const redirectUri = window.location.origin;
    const scope = encodeURIComponent(
      'openid email profile https://www.googleapis.com/auth/drive.file'
    );
    const oauthUrl =
      `https://accounts.google.com/o/oauth2/v2/auth` +
      `?client_id=${encodeURIComponent(id)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=token` +
      `&scope=${scope}` +
      `&include_granted_scopes=true` +
      `&state=vaultzero_google_oauth`;
    localStorage.setItem('vz_google_client_id', id);
    window.location.href = oauthUrl;
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--fg)] flex flex-col justify-between px-6 py-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center shadow-[var(--shadow-sm)]">
            <svg viewBox="0 0 24 24" className="w-4.5 h-4.5" fill="none">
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
          <span className="font-semibold tracking-tight text-[15px]">VaultZero</span>
        </div>

        <div className="flex items-center gap-2">
          {installPrompt && (
            <button
              onClick={() => installPrompt.prompt()}
              className="h-7.5 px-2.5 rounded-full border border-[var(--emerald)]/30 bg-[var(--emerald-soft)] text-[var(--emerald)] text-[11.5px] font-medium flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> Install App
            </button>
          )}
          <span className="text-[12px] font-mono text-[var(--fg-subtle)] px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)]">
            ₹0 / month · Forever free
          </span>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-auto py-10 animate-fade-in">
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase text-[var(--emerald)] bg-[var(--emerald-soft)] px-3 py-1 rounded-full mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            Multi-Cloud · Argon2id + AES-256-GCM
          </div>
          <h1 className="text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] mb-3">
            All your free clouds.<br />One blazing vault.
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--fg-muted)]">
            Merge Google Drive, OneDrive, Cloudflare R2, Backblaze B2 & Dropbox into one
            ultra-fast, encrypted drive with an optional zero-knowledge Locked Safe.
          </p>
        </div>

        <div className="surface rounded-2xl p-6 shadow-[var(--shadow-md)] space-y-4">
          <button
            onClick={handleDemoGoogleSignIn}
            className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2.5 hover:opacity-92 transition-opacity shadow-[var(--shadow-sm)]"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="currentColor" d="M21.8 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.52Z" />
              <path fill="currentColor" opacity=".75" d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z" />
              <path fill="currentColor" opacity=".55" d="M6.28 13.74a6 6 0 0 1 0-3.48V7.62H2.87a10 10 0 0 0 0 8.76l3.41-2.64Z" />
              <path fill="currentColor" opacity=".85" d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.98 14.76 2 12 2a10 10 0 0 0-9.13 5.62l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21Z" />
            </svg>
            Continue with Google
            <ArrowRight className="w-3.5 h-3.5 opacity-70" />
          </button>

          <input
            type="email"
            value={customEmail}
            onChange={(e) => setCustomEmail(e.target.value)}
            placeholder="Optional: preview email (default alex.rivera@gmail.com)"
            className="w-full h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--border-strong)]"
          />

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
            <span className="text-[11.5px] text-[var(--fg-subtle)]">
              Instant local encrypted sandbox ready
            </span>
            <button
              onClick={() => {
                setShowOAuthConfig(!showOAuthConfig);
                setError('');
              }}
              className="text-[11.5px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors"
            >
              {showOAuthConfig ? 'Hide OAuth' : 'Use real Google OAuth'}
            </button>
          </div>

          {showOAuthConfig && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] space-y-2.5 animate-fade-in">
              <div className="text-[12px] font-medium flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[var(--indigo)]" />
                Connect Live Google Drive API (₹0)
              </div>
              <p className="text-[11.5px] text-[var(--fg-muted)] leading-relaxed">
                Paste a free Google Cloud OAuth Web Client ID with{' '}
                <code className="font-mono text-[11px]">{window.location.origin}</code> added to
                Authorized Redirect URIs.
              </p>
              <input
                type="text"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setError('');
                }}
                placeholder="123456-abc.apps.googleusercontent.com"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-[12px] font-mono focus:outline-none focus:border-[var(--indigo)]"
              />
              {error && <p className="text-[11.5px] text-[var(--rose)]">{error}</p>}
              <button
                onClick={handleRealGoogleOAuth}
                className="w-full h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium transition-colors"
              >
                Launch Google OAuth Sign-In
              </button>
            </div>
          )}
        </div>

        {/* Viral "How Much Will You Save?" calculator */}
        <div className="surface rounded-2xl p-4 mt-4 space-y-3">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium flex items-center gap-1.5 text-[var(--fg-muted)]">
              <Calculator className="w-3.5 h-3.5 text-[var(--emerald)]" />
              5-year savings vs {plan.provider}
            </span>
            <div className="flex items-center gap-1">
              {PLANS.map((p, i) => (
                <button
                  key={p.label}
                  onClick={() => setPlanIdx(i)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono transition-colors ${
                    planIdx === i
                      ? 'bg-[var(--bg-active)] text-[var(--fg)]'
                      : 'text-[var(--fg-subtle)] hover:text-[var(--fg)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <div className="text-[24px] font-semibold text-[var(--emerald)] tabular tracking-tight">
              Save ₹{fiveYearINR.toLocaleString()}
            </div>
            <div className="text-[11.5px] font-mono text-[var(--fg-subtle)]">
              ~${fiveYearUSD} over 5 yrs
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-4 text-center">
          <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]/60">
            <Cloud className="w-4 h-4 mx-auto mb-1.5 text-[var(--fg-muted)]" />
            <div className="text-[11.5px] font-medium">42 GB+ Free</div>
            <div className="text-[10.5px] text-[var(--fg-subtle)]">Merged pool</div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]/60">
            <Zap className="w-4 h-4 mx-auto mb-1.5 text-[var(--emerald)]" />
            <div className="text-[11.5px] font-medium">0 ms Cache</div>
            <div className="text-[10.5px] text-[var(--fg-subtle)]">Parallel chunks</div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]/60">
            <Lock className="w-4 h-4 mx-auto mb-1.5 text-[var(--indigo)]" />
            <div className="text-[11.5px] font-medium">Locked Safe</div>
            <div className="text-[10.5px] text-[var(--fg-subtle)]">Argon2id + 24w</div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--fg-subtle)]">
        <span>Installable on Mac · Windows · Android · iOS (Add to Home Screen)</span>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setShowPromo(true)}
            className="inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors"
          >
            <Play className="w-3 h-3 text-[var(--emerald)]" /> 20s Demo Video
          </button>
          <a
            href="https://github.com/sponsors/Ganesh-970"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-pink-400 hover:text-pink-300 transition-colors"
          >
            <Heart className="w-3 h-3" /> Sponsor
          </a>
        </div>
      </footer>

      {showPromo && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowPromo(false)}
        >
          <div
            className="surface rounded-2xl max-w-3xl w-full overflow-hidden shadow-[var(--shadow-md)] animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <span className="text-[13px] font-semibold">VaultZero — 20-Second Overview</span>
              <button
                onClick={() => setShowPromo(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              src="./vaultzero-promo-20s.mp4"
              controls
              autoPlay
              loop
              className="w-full bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
