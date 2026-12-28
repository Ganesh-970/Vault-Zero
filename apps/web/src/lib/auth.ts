// VaultZero Clean Email + Password Authentication Engine
// - Uses live Cloudflare Workers + D1 API when reachable (server-enforced owner_id isolation).
// - NEVER falsely reports "Incorrect password" on network/CORS/TLS errors.
// - Falls back gracefully to per-user isolated local vaultzero_db_v3 if an ISP blocks workers.dev.

import { bufToHex, randomBytes, sha256Hex } from './crypto';
import { apiLogin, apiRegister, getApiBaseUrl } from './apiClient';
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

const ACCOUNTS_KEY = 'vz_email_accounts_v2';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

export async function deriveUserIdFromEmail(email: string): Promise<string> {
  const hash = await sha256Hex(normalizeEmail(email));
  return `u_${hash.slice(0, 20)}`;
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

function makeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VZ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const m = err.message.toLowerCase();
  return m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed') || m.includes('aborted');
}

async function createLocalAccount(fullName: string, email: string, password: string): Promise<UserProfile> {
  const norm = normalizeEmail(email);
  const cleanName = fullName.trim();
  const accounts = loadAccounts();
  if (accounts[norm]) {
    throw new Error('An account with this email already exists. Switch to Sign In.');
  }
  const userId = await deriveUserIdFromEmail(norm);
  const saltHex = bufToHex(randomBytes(16));
  const passwordHashHex = await sha256Hex(`${saltHex}:${password}`);

  const profile = {
    id: userId,
    name: cleanName,
    email: norm,
    avatarInitials: makeInitials(cleanName),
  };

  accounts[norm] = { ...profile, saltHex, passwordHashHex, createdAt: Date.now() };
  saveAccounts(accounts);
  return { ...profile, mode: 'email_password', signedInAt: Date.now() };
}

async function verifyLocalAccount(email: string, password: string): Promise<UserProfile | null> {
  const acc = findAccountByEmail(email);
  if (!acc) return null;
  const candidate = await sha256Hex(`${acc.saltHex}:${password}`);
  if (candidate !== acc.passwordHashHex) return null;
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    avatarInitials: acc.avatarInitials,
    mode: 'email_password',
    signedInAt: Date.now(),
  };
}

export async function createAccount(
  fullName: string,
  email: string,
  password: string
): Promise<UserProfile> {
  const norm = normalizeEmail(email);
  if (getApiBaseUrl()) {
    try {
      return await apiRegister(fullName.trim(), norm, password);
    } catch (err) {
      // Only fall back to local isolated DB if network/TLS/CORS blocks the Worker
      if (!isNetworkFailure(err)) throw err;
    }
  }
  return createLocalAccount(fullName, norm, password);
}

export async function verifyAccountPassword(
  email: string,
  password: string
): Promise<UserProfile | null> {
  const norm = normalizeEmail(email);
  if (getApiBaseUrl()) {
    try {
      return await apiLogin(norm, password);
    } catch (err) {
      // If server responded with real HTTP error (401/404), check message accurately; only fall back on network failure
      if (!isNetworkFailure(err)) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        // If user created their account locally before cloud API was enabled, allow local verify smoothly!
        if (msg.includes('no account found')) {
          return verifyLocalAccount(norm, password);
        }
        return null;
      }
    }
  }
  return verifyLocalAccount(norm, password);
}
