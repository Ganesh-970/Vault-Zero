import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Zap,
  Cloud,
  ArrowRight,
  Lock,
  Mail,
  User,
  Download,
  Calculator,
  Play,
  X,
  Heart,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { UserProfile } from '../types';
import {
  createAccount,
  findAccountByEmail,
  isValidEmail,
  normalizeEmail,
  verifyAccountPassword,
} from '../lib/auth';

interface AuthScreenProps {
  onSignIn: (user: UserProfile) => void;
}

const PLANS = [
  { label: '100 GB', inrPerMonth: 130, usdPerMonth: 1.99, provider: 'Google One' },
  { label: '200 GB', inrPerMonth: 210, usdPerMonth: 2.99, provider: 'iCloud+ / Google One' },
  { label: '2 TB', inrPerMonth: 650, usdPerMonth: 9.99, provider: 'Google One / Dropbox' },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSignIn }) => {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [suggestSignup, setSuggestSignup] = useState(false);

  const [planIdx, setPlanIdx] = useState(0);
  const [showPromo, setShowPromo] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const switchTab = (next: 'login' | 'signup') => {
    setTab(next);
    setError('');
    setSuggestSignup(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuggestSignup(false);

    const norm = normalizeEmail(email);
    if (!isValidEmail(norm)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const existing = findAccountByEmail(norm);
      if (tab === 'login') {
        const verified = await verifyAccountPassword(norm, password);
        if (!verified) {
          if (!existing) {
            setError('No account found for this email yet (or wrong password).');
            setSuggestSignup(true);
          } else {
            setError('Incorrect password. Please try again.');
          }
          return;
        }
        onSignIn(verified);
      } else {
        if (fullName.trim().length < 2) {
          setError('Please enter your full name.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        try {
          const user = await createAccount(fullName, norm, password);
          onSignIn(user);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not create account.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const plan = PLANS[planIdx];
  const fiveYearINR = plan.inrPerMonth * 12 * 5;
  const fiveYearUSD = Math.round(plan.usdPerMonth * 12 * 5);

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

      <main className="max-w-md w-full mx-auto my-auto py-8 animate-fade-in">
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase text-[var(--emerald)] bg-[var(--emerald-soft)] px-3 py-1 rounded-full mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            Argon2id + AES-256-GCM
          </div>
          <h1 className="text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] mb-2.5">
            All your free clouds.<br />One blazing vault.
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--fg-muted)]">
            {tab === 'login'
              ? 'Sign in with your email and password.'
              : 'New here? Create your free encrypted account in seconds.'}
          </p>
        </div>

        <div className="surface rounded-2xl p-6 shadow-[var(--shadow-md)] space-y-4">
          <div className="flex p-0.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => switchTab('login')}
              className={`flex-1 h-8.5 rounded-lg text-[13px] font-medium transition-colors ${
                tab === 'login'
                  ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--fg-subtle)] hover:text-[var(--fg)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchTab('signup')}
              className={`flex-1 h-8.5 rounded-lg text-[13px] font-medium transition-colors ${
                tab === 'signup'
                  ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--fg-subtle)] hover:text-[var(--fg)]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'signup' && (
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--fg-muted)] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> Full name
                </span>
                <input
                  type="text"
                  autoFocus
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter your name"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--emerald)]"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-[var(--fg-muted)] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> Email address
              </span>
              <input
                type="email"
                autoFocus={tab === 'login'}
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError('');
                  setSuggestSignup(false);
                }}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--emerald)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-[var(--fg-muted)] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Password
              </span>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder={tab === 'signup' ? 'Create password (min 6 chars)' : 'Enter your password'}
                  className="w-full h-11 px-3.5 pr-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--emerald)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {tab === 'signup' && (
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--fg-muted)]">Confirm password</span>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Re-enter your password"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--emerald)]"
                />
              </label>
            )}

            {error && (
              <div className="space-y-2">
                <p className="text-[12px] text-[var(--rose)]">{error}</p>
                {suggestSignup && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmPassword(password);
                      switchTab('signup');
                    }}
                    className="w-full h-9 rounded-lg border border-[var(--emerald)]/30 bg-[var(--emerald-soft)] text-[var(--emerald)] text-[12.5px] font-medium"
                  >
                    Create a new account with this email →
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2 hover:opacity-92 transition-opacity shadow-[var(--shadow-sm)]"
            >
              {busy ? 'Please wait…' : tab === 'login' ? 'Sign In' : 'Create Account'}
              <ArrowRight className="w-4 h-4 opacity-80" />
            </button>
          </form>

          <div className="text-center pt-1 border-t border-[var(--border)] text-[12px] text-[var(--fg-subtle)]">
            {tab === 'login' ? (
              <>
                New to VaultZero?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className="font-medium text-[var(--emerald)] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="font-medium text-[var(--emerald)] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>

        {/* 5-year savings calculator */}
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
        <span>Installable on Mac · Windows · Android · iOS</span>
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
            <video src="./vaultzero-promo-20s.mp4" controls autoPlay loop className="w-full bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};
