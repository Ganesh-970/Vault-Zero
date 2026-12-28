import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Zap,
  Cloud,
  ArrowRight,
  Lock,
  Mail,
  KeyRound,
  Download,
  Calculator,
  Play,
  X,
  Heart,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  Settings2,
} from 'lucide-react';
import type { UserProfile } from '../types';
import {
  createOrUpdateAccountPassword,
  findAccountByEmail,
  generate4DigitOtp,
  getEmailJsConfig,
  isValidEmail,
  normalizeEmail,
  saveEmailJsConfig,
  sendOtpEmail,
  verifyAccountPassword,
} from '../lib/auth';

interface AuthScreenProps {
  onSignIn: (user: UserProfile) => void;
}

type Step = 'email' | 'otp' | 'set_password' | 'login_password';

const PLANS = [
  { label: '100 GB', inrPerMonth: 130, usdPerMonth: 1.99, provider: 'Google One' },
  { label: '200 GB', inrPerMonth: 210, usdPerMonth: 2.99, provider: 'iCloud+ / Google One' },
  { label: '2 TB', inrPerMonth: 650, usdPerMonth: 9.99, provider: 'Google One / Dropbox' },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSignIn }) => {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '']);
  const [expectedOtp, setExpectedOtp] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number>(0);
  const [otpMode, setOtpMode] = useState<'sent' | 'sandbox' | null>(null);
  const [resendTimer, setResendTimer] = useState<number>(0);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Optional ₹0 EmailJS config panel
  const [showMailSetup, setShowMailSetup] = useState(false);
  const [svcId, setSvcId] = useState(() => getEmailJsConfig()?.serviceId || '');
  const [tplId, setTplId] = useState(() => getEmailJsConfig()?.templateId || '');
  const [pubKey, setPubKey] = useState(() => getEmailJsConfig()?.publicKey || '');

  const [planIdx, setPlanIdx] = useState(0);
  const [showPromo, setShowPromo] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const dispatchOtp = async (targetEmail: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    const code = generate4DigitOtp();
    setExpectedOtp(code);
    setOtpExpiresAt(Date.now() + 10 * 60_000);
    setOtpDigits(['', '', '', '']);
    const result = await sendOtpEmail(targetEmail, code);
    setOtpMode(result.mode);
    setResendTimer(30);
    setStep('otp');
    if (result.mode === 'sent') {
      setNotice(`We sent a 4-digit OTP to ${targetEmail}. Check your inbox.`);
    } else {
      setNotice(
        result.error
          ? `${result.error}. Verification code: ${code}`
          : `No mail server connected yet (₹0 demo mode) — your 4-digit OTP is ${code}`
      );
    }
    setBusy(false);
    setTimeout(() => otpRefs.current[0]?.focus(), 80);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const norm = normalizeEmail(email);
    if (!isValidEmail(norm)) {
      setError('Please enter a valid email address.');
      return;
    }
    setEmail(norm);
    const existing = findAccountByEmail(norm);
    if (existing) {
      setPassword('');
      setStep('login_password');
      return;
    }
    await dispatchOtp(norm);
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '').slice(0, 1);
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    setError('');
    if (clean && index < 3) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (text.length === 4) {
      e.preventDefault();
      setOtpDigits(text.split(''));
      otpRefs.current[3]?.focus();
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = otpDigits.join('');
    if (entered.length !== 4) {
      setError('Enter all 4 digits of your verification code.');
      return;
    }
    if (!expectedOtp || Date.now() > otpExpiresAt) {
      setError('OTP expired. Tap Resend code to get a new 4-digit OTP.');
      return;
    }
    if (entered !== expectedOtp) {
      setError('Incorrect OTP. Please double-check the 4 digits.');
      return;
    }
    setError('');
    setNotice('');
    setPassword('');
    setConfirmPassword('');
    setStep('set_password');
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const user = await createOrUpdateAccountPassword(email, password);
      onSignIn(user);
    } catch {
      setError('Could not save password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoginPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const user = await verifyAccountPassword(email, password);
    setBusy(false);
    if (!user) {
      setError('Wrong password. Try again or reset using a 4-digit OTP.');
      return;
    }
    onSignIn(user);
  };

  const handleSaveEmailJs = () => {
    if (!svcId.trim() || !tplId.trim() || !pubKey.trim()) {
      saveEmailJsConfig(null);
      setNotice('EmailJS cleared — using in-app OTP mode.');
    } else {
      saveEmailJsConfig({
        serviceId: svcId.trim(),
        templateId: tplId.trim(),
        publicKey: pubKey.trim(),
      });
      setNotice('Real email delivery enabled via EmailJS (₹0 free tier)!');
    }
    setShowMailSetup(false);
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
            Email OTP · Argon2id + AES-256-GCM
          </div>
          <h1 className="text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] mb-2.5">
            All your free clouds.<br />One blazing vault.
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--fg-muted)]">
            {step === 'email' && 'Sign in or create your free encrypted account with your email.'}
            {step === 'otp' && `Enter the 4-digit verification code for ${email}.`}
            {step === 'set_password' && 'Verification complete! Create your account password.'}
            {step === 'login_password' && `Welcome back! Enter your password for ${email}.`}
          </p>
        </div>

        <div className="surface rounded-2xl p-6 shadow-[var(--shadow-md)] space-y-4">
          {/* Step progress dots */}
          {step !== 'login_password' && (
            <div className="flex items-center justify-center gap-2 pb-1">
              {(['email', 'otp', 'set_password'] as const).map((s, i) => (
                <div
                  key={s}
                  className={`h-1 rounded-full transition-all ${
                    step === s
                      ? 'w-8 bg-[var(--emerald)]'
                      : i < (['email', 'otp', 'set_password'].indexOf(step))
                      ? 'w-4 bg-[var(--emerald)]/60'
                      : 'w-4 bg-[var(--bg-active)]'
                  }`}
                />
              ))}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl bg-[var(--emerald-soft)] border border-[var(--emerald)]/25 text-[12px] text-[var(--emerald)] flex items-start gap-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {/* STEP 1: Enter Email */}
          {step === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--fg-muted)] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Email address
                </span>
                <input
                  type="email"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--emerald)]"
                />
              </label>

              {error && <p className="text-[12px] text-[var(--rose)]">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2 hover:opacity-92 transition-opacity shadow-[var(--shadow-sm)]"
              >
                {busy ? 'Sending 4-digit OTP…' : 'Continue with Email'}
                <ArrowRight className="w-4 h-4 opacity-80" />
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-[11.5px] text-[var(--fg-subtle)]">
                <span>
                  {getEmailJsConfig() ? 'Real email OTP active' : 'Instant 4-digit OTP ready'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowMailSetup(!showMailSetup)}
                  className="inline-flex items-center gap-1 font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <Settings2 className="w-3 h-3" /> Email setup
                </button>
              </div>

              {showMailSetup && (
                <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] space-y-2.5 animate-fade-in">
                  <div className="text-[12px] font-medium">Real Email OTP (EmailJS Free · ₹0)</div>
                  <p className="text-[11px] text-[var(--fg-muted)] leading-relaxed">
                    Optional: plug in your free EmailJS keys (200 real emails/month) with template variable{' '}
                    <code className="font-mono">{'{{otp_code}}'}</code> & <code className="font-mono">{'{{to_email}}'}</code>.
                  </p>
                  <input value={svcId} onChange={(e) => setSvcId(e.target.value)} placeholder="Service ID" className="w-full h-8.5 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-[12px] font-mono" />
                  <input value={tplId} onChange={(e) => setTplId(e.target.value)} placeholder="Template ID" className="w-full h-8.5 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-[12px] font-mono" />
                  <input value={pubKey} onChange={(e) => setPubKey(e.target.value)} placeholder="Public Key" className="w-full h-8.5 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-[12px] font-mono" />
                  <button type="button" onClick={handleSaveEmailJs} className="w-full h-8.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[12px] font-medium hover:bg-[var(--bg-hover)]">
                    Save Email Settings
                  </button>
                </div>
              )}
            </form>
          )}

          {/* STEP 2: Verify 4-Digit OTP */}
          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-center gap-3 py-1" onPaste={handleOtpPaste}>
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpRefs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    className="w-14 h-15 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-center text-[26px] font-mono font-semibold focus:outline-none focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/20"
                  />
                ))}
              </div>

              {otpMode === 'sandbox' && expectedOtp && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setOtpDigits(expectedOtp.split(''))}
                    className="text-[11.5px] font-mono text-[var(--emerald)] hover:underline"
                  >
                    Auto-fill code ({expectedOtp})
                  </button>
                </div>
              )}

              {error && <p className="text-[12px] text-[var(--rose)] text-center">{error}</p>}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2 hover:opacity-92 transition-opacity"
              >
                <KeyRound className="w-4 h-4" />
                Verify 4-Digit OTP
              </button>

              <div className="flex items-center justify-between text-[12px] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError('');
                    setNotice('');
                  }}
                  className="inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Change email
                </button>
                <button
                  type="button"
                  disabled={resendTimer > 0 || busy}
                  onClick={() => dispatchOtp(email)}
                  className="font-medium text-[var(--emerald)] disabled:text-[var(--fg-subtle)]"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Create Password after OTP verified */}
          {step === 'set_password' && (
            <form onSubmit={handleSetPassword} className="space-y-3.5">
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Create a password (min 6 chars)"
                  className="w-full h-11 px-3.5 pr-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] focus:outline-none focus:border-[var(--emerald)]"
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
                placeholder="Confirm password"
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] focus:outline-none focus:border-[var(--emerald)]"
              />

              {error && <p className="text-[12px] text-[var(--rose)]">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2 hover:opacity-92 transition-opacity"
              >
                <Lock className="w-4 h-4" />
                {busy ? 'Saving securely…' : 'Save Password & Enter VaultZero'}
              </button>
            </form>
          )}

          {/* RETURNING USER: Password Login */}
          {step === 'login_password' && (
            <form onSubmit={handleLoginPassword} className="space-y-3.5">
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter your password"
                  className="w-full h-11 px-3.5 pr-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[14px] focus:outline-none focus:border-[var(--emerald)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {error && <p className="text-[12px] text-[var(--rose)]">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[14px] flex items-center justify-center gap-2 hover:opacity-92 transition-opacity"
              >
                {busy ? 'Checking…' : 'Sign In'}
                <ArrowRight className="w-4 h-4 opacity-80" />
              </button>

              <div className="flex items-center justify-between text-[12px] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Change email
                </button>
                <button
                  type="button"
                  onClick={() => dispatchOtp(email)}
                  className="font-medium text-[var(--emerald)] hover:underline"
                >
                  Reset via 4-digit OTP
                </button>
              </div>
            </form>
          )}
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
