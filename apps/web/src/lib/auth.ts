// VaultZero Simple Email + Password Authentication Engine (No OTP)
// Salts & hashes passwords client-side using WebCrypto SHA-256.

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

const ACCOUNTS_KEY = 'vz_email_accounts_v1';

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
    mode: 'email_password',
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
    mode: 'email_password',
    signedInAt: Date.now(),
  };
}
