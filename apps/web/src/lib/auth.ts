// VaultZero Email + 4-Digit OTP + Password Authentication Engine
// - Removes Google Sign-In completely.
// - Generates cryptographically random 4-digit OTPs with 10-min expiry.
// - Supports REAL email delivery via EmailJS Free Tier (200 emails/mo, ₹0, zero backend).
// - When EmailJS keys aren't configured, shows the OTP cleanly in-app so users can test immediately.

import { bufToHex, randomBytes, sha256Hex } from './crypto';
import type { UserProfile } from '../types';

export interface StoredAccount {
  id: string;
  email: string;
  name: string;
  avatarInitials: string;
  saltHex: string;
  passwordHashHex: string;
  createdAt: number;
}

export interface EmailJsConfig {
  serviceId: string;
  templateId: string;
  publicKey: string;
}

const ACCOUNTS_KEY = 'vz_email_accounts_v1';
const EMAILJS_KEY = 'vz_emailjs_config_v1';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

function loadAccounts(): Record<string, StoredAccount> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredAccount>) : {};
  } catch {
    return {};
  }
}

function saveAccounts(accounts: Record<string, StoredAccount>): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function findAccountByEmail(email: string): StoredAccount | null {
  const accounts = loadAccounts();
  return accounts[normalizeEmail(email)] || null;
}

export function generate4DigitOtp(): string {
  const rnd = new Uint32Array(1);
  crypto.getRandomValues(rnd);
  return String(rnd[0] % 10000).padStart(4, '0');
}

export function getEmailJsConfig(): EmailJsConfig | null {
  const envService = import.meta.env.VITE_EMAILJS_SERVICE_ID as string | undefined;
  const envTemplate = import.meta.env.VITE_EMAILJS_TEMPLATE_ID as string | undefined;
  const envPublic = import.meta.env.VITE_EMAILJS_PUBLIC_KEY as string | undefined;
  if (envService && envTemplate && envPublic) {
    return { serviceId: envService, templateId: envTemplate, publicKey: envPublic };
  }
  try {
    const raw = localStorage.getItem(EMAILJS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EmailJsConfig;
    if (parsed.serviceId && parsed.templateId && parsed.publicKey) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function saveEmailJsConfig(cfg: EmailJsConfig | null): void {
  if (!cfg) localStorage.removeItem(EMAILJS_KEY);
  else localStorage.setItem(EMAILJS_KEY, JSON.stringify(cfg));
}

/**
 * Send a 4-digit OTP to the user's email.
 * - Uses EmailJS Free Tier API if configured (sends a real email for ₹0).
 * - Otherwise returns mode: 'sandbox' with the generated OTP so the app stays usable immediately.
 */
export async function sendOtpEmail(
  email: string,
  otp: string
): Promise<{ mode: 'sent' | 'sandbox'; error?: string }> {
  const cfg = getEmailJsConfig();
  if (!cfg) {
    return { mode: 'sandbox' };
  }
  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: cfg.serviceId,
        template_id: cfg.templateId,
        user_id: cfg.publicKey,
        template_params: {
          to_email: normalizeEmail(email),
          otp_code: otp,
          app_name: 'VaultZero',
        },
      }),
    });
    if (!res.ok) {
      return { mode: 'sandbox', error: `EmailJS returned ${res.status}` };
    }
    return { mode: 'sent' };
  } catch {
    return { mode: 'sandbox', error: 'Network unavailable — switched to in-app OTP' };
  }
}

export function deriveProfileFromEmail(email: string, id?: string): {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
} {
  const norm = normalizeEmail(email);
  const local = norm.split('@')[0].replace(/[._-]+/g, ' ');
  const name =
    local
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(' ') || 'Vault User';
  const avatarInitials = name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  return {
    id: id || `usr_${Date.now()}`,
    name,
    email: norm,
    avatarInitials,
  };
}

export async function createOrUpdateAccountPassword(
  email: string,
  password: string
): Promise<UserProfile> {
  const norm = normalizeEmail(email);
  const accounts = loadAccounts();
  const existing = accounts[norm];
  const saltHex = bufToHex(randomBytes(16));
  const passwordHashHex = await sha256Hex(`${saltHex}:${password}`);
  const profile = deriveProfileFromEmail(norm, existing?.id);

  accounts[norm] = {
    ...profile,
    saltHex,
    passwordHashHex,
    createdAt: existing?.createdAt || Date.now(),
  };
  saveAccounts(accounts);

  return {
    ...profile,
    mode: 'email_otp',
    signedInAt: Date.now(),
  };
}

export async function verifyAccountPassword(
  email: string,
  password: string
): Promise<UserProfile | null> {
  const acc = findAccountByEmail(email);
  if (!acc) return null;
  const candidate = await sha256Hex(`${acc.saltHex}:${password}`);
  if (candidate !== acc.passwordHashHex) return null;
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    avatarInitials: acc.avatarInitials,
    mode: 'email_otp',
    signedInAt: Date.now(),
  };
}
