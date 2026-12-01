import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

import type { TotpCode } from '@/types/vault';

export type TotpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';

export interface TotpConfig {
  secret: string;
  algorithm: TotpAlgorithm;
  digits: number;
  period: number;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const HASHERS = {
  SHA1: sha1,
  SHA256: sha256,
  SHA512: sha512
} as const;

function normalizeBase32(input: string): string {
  return input.replace(/[\s-]/g, '').replace(/=+$/g, '').toUpperCase();
}

export function base32Decode(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = normalizeBase32(input);
  if (cleaned.length === 0) throw new Error('Empty TOTP secret');

  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 character: '${ch}'`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  const buf = new Uint8Array(new ArrayBuffer(out.length));
  buf.set(out);
  return buf;
}

export function parseTotpUri(input: string): TotpConfig {
  if (!input || !input.trim()) throw new Error('Empty TOTP input');
  const raw = input.trim();

  if (raw.toLowerCase().startsWith('otpauth://')) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new Error('Malformed otpauth URI');
    }

    const type = (url.host || url.hostname || '').toLowerCase();
    if (type !== 'totp') {
      throw new Error(`Unsupported OTP type: ${type || '(missing)'}`);
    }

    const params = url.searchParams;
    const secret = params.get('secret');
    if (!secret) throw new Error('otpauth URI is missing a secret');

    const algorithm = (params.get('algorithm') || 'SHA1').toUpperCase();
    if (algorithm !== 'SHA1' && algorithm !== 'SHA256' && algorithm !== 'SHA512') {
      throw new Error(`Unsupported TOTP algorithm: ${algorithm}`);
    }

    const digits = parseInt(params.get('digits') || '6', 10);
    if (digits !== 6 && digits !== 7 && digits !== 8) {
      throw new Error(`Unsupported TOTP digit count: ${digits}`);
    }

    const period = parseInt(params.get('period') || '30', 10);
    if (!Number.isFinite(period) || period < 5 || period > 300) {
      throw new Error(`Unsupported TOTP period: ${period}`);
    }

    return {
      secret: normalizeBase32(secret),
      algorithm,
      digits,
      period
    };
  }

  return {
    secret: normalizeBase32(raw),
    algorithm: 'SHA1',
    digits: 6,
    period: 30
  };
}

function counterToBytes(counter: bigint): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(8));
  let v = counter;
  for (let i = 7; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function dynamicTruncate(hash: Uint8Array, digits: number): string {
  const offset = hash[hash.length - 1] & 0x0f;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return (binary % mod).toString().padStart(digits, '0');
}

export function computeTotp(config: TotpConfig, now: number = Date.now()): TotpCode {
  const secret = base32Decode(config.secret);
  if (secret.length < 10) {
    secret.fill(0);
    throw new Error('TOTP secret is too short (minimum 10 bytes)');
  }

  const counter = BigInt(Math.floor(now / 1000 / config.period));
  const message = counterToBytes(counter);

  try {
    const digest = hmac(HASHERS[config.algorithm], secret, message);
    const code = dynamicTruncate(digest, config.digits);
    const elapsed = Math.floor(now / 1000) % config.period;
    const remaining = config.period - elapsed;
    return { code, remaining, period: config.period };
  } finally {
    secret.fill(0);
    message.fill(0);
  }
}

export function totpRemainingMs(config: TotpConfig, now: number = Date.now()): number {
  const elapsedSec = (now / 1000) % config.period;
  return Math.max(0, Math.round((config.period - elapsedSec) * 1000));
}

export function tryComputeTotp(raw: string, now: number = Date.now()): TotpCode | null {
  if (!raw || !raw.trim()) return null;
  return computeTotp(parseTotpUri(raw), now);
}