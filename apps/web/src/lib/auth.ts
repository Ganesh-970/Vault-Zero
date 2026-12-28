// VaultZero Clean Email + Password Authentication Engine
// - Sign In: Email + Password
// - Create Account: Full Name + Email + Password
// Uses deterministic userId = 'u_' + sha256(email).slice(0, 20) so every email ALWAYS maps
// to its own completely isolated vault database record & unique AES-256-GCM key.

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

export async function createAccount(
  fullName: string,
  email: string,
  password: string
): Promise<UserProfile> {
  if (getApiBaseUrl()) {
    return apiRegister(fullName.trim(), normalizeEmail(email), password);
  }
  const norm = normalizeEmail(email);
  const cleanName = fullName.trim();
  const accounts = loadAccounts();
  const userId = await deriveUserIdFromEmail(norm);
  const saltHex = bufToHex(randomBytes(16));
  const passwordHashHex = await sha256Hex(`${saltHex}:${password}`);

  const profile = {
    id: userId,
    name: cleanName,
    email: norm,
    avatarInitials: makeInitials(cleanName),
  };

  accounts[norm] = {
    ...profile,
    saltHex,
    passwordHashHex,
    createdAt: Date.now(),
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
  if (getApiBaseUrl()) {
    try {
      return await apiLogin(normalizeEmail(email), password);
    } catch {
      return null;
    }
  }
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
