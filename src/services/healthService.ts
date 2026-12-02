import { cryptoEngine } from '@/crypto/engine';
import type {
  DecryptedVaultItem,
  HealthIssue,
  HealthReport,
  LoginItemPayload
} from '@/types/vault';

type HibpSuffixCounts = Record<string, number>;

interface BucketEntry {
  id: string;
  name: string;
}

const hibpPrefixCache = new Map<string, HibpSuffixCounts>();

export function clearHealthCache(): void {
  hibpPrefixCache.clear();
}

function evaluatePasswordStrength(password: string): { isWeak: boolean; reason: string } {
  if (!password) {
    return { isWeak: true, reason: 'Password is empty' };
  }
  if (password.length < 10) {
    return { isWeak: true, reason: `Too short (${password.length} characters — use 14+)` };
  }
  if (password.length < 12) {
    return { isWeak: true, reason: `Below recommended length (${password.length} characters)` };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const classes = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  if (classes === 1 && password.length < 18) {
    return { isWeak: true, reason: 'Uses only one character type' };
  }

  if (/^(.)\1+$/.test(password) || /^(0123|1234|abcd|qwerty|password|admin)/i.test(password)) {
    return { isWeak: true, reason: 'Contains a predictable sequence or common word' };
  }

  return { isWeak: false, reason: '' };
}

function isInsecureHttpUrl(rawUri: string): string | null {
  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith('http://')) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return null;
    return parsed.host || trimmed;
  } catch {
    return trimmed;
  }
}

async function queryHibpPrefix(
  prefix: string,
  signal?: AbortSignal
): Promise<HibpSuffixCounts> {
  const cached = hibpPrefixCache.get(prefix);
  if (cached) return cached;

  const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
    method: 'GET',
    headers: { 'Add-Padding': 'true' },
    signal
  });

  if (!res.ok) {
    throw new Error(`HIBP lookup failed (HTTP ${res.status})`);
  }

  const body = await res.text();
  const suffixMap: HibpSuffixCounts = {};

  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [suffix, countStr] = trimmed.split(':');
    if (suffix && countStr) {
      const count = parseInt(countStr, 10);
      if (Number.isFinite(count) && count > 0) {
        suffixMap[suffix.toUpperCase()] = count;
      }
    }
  }

  hibpPrefixCache.set(prefix, suffixMap);
  return suffixMap;
}

export interface RunHealthAuditOptions {
  checkBreaches?: boolean;
  onProgress?: (completed: number, total: number) => void;
  signal?: AbortSignal;
}

export async function runVaultHealthAudit(
  items: readonly DecryptedVaultItem[],
  options: RunHealthAuditOptions = {}
): Promise<HealthReport> {
  const { checkBreaches = true, onProgress, signal } = options;

  const activeLogins = items.filter(
    (item): item is DecryptedVaultItem & { payload: LoginItemPayload } =>
      item.deletedAt === null && item.payload.type === 'login'
  );

  const weak: HealthIssue[] = [];
  const reused: HealthIssue[] = [];
  const insecure: HealthIssue[] = [];
  const exposed: HealthIssue[] = [];

  const passwordBuckets = new Map<string, BucketEntry[]>();

  for (const item of activeLogins) {
    const name = item.payload.name || '(No name)';
    const pw = item.payload.login.password;

    const strength = evaluatePasswordStrength(pw);
    if (strength.isWeak) {
      weak.push({ itemId: item.id, itemName: name, detail: strength.reason });
    }

    if (pw) {
      const bucket = passwordBuckets.get(pw) ?? [];
      bucket.push({ id: item.id, name });
      passwordBuckets.set(pw, bucket);
    }

    for (const u of item.payload.login.uris) {
      const insecureHost = isInsecureHttpUrl(u.uri);
      if (insecureHost) {
        insecure.push({
          itemId: item.id,
          itemName: name,
          detail: `Uses unencrypted HTTP (${insecureHost})`
        });
        break;
      }
    }
  }

  for (const [, group] of passwordBuckets) {
    if (group.length > 1) {
      for (const entry of group) {
        reused.push({
          itemId: entry.id,
          itemName: entry.name,
          detail: `Shared across ${group.length} logins`
        });
      }
    }
  }

  if (checkBreaches) {
    const uniquePasswords = Array.from(passwordBuckets.keys());
    const total = uniquePasswords.length;
    let completed = 0;

    for (const pw of uniquePasswords) {
      if (signal?.aborted) break;
      const fullHash = (await cryptoEngine.sha1Hex(pw)).toUpperCase();
      const prefix = fullHash.slice(0, 5);
      const suffix = fullHash.slice(5);

      const rangeMap = await queryHibpPrefix(prefix, signal);
      const breachCount = rangeMap[suffix];

      if (breachCount && breachCount > 0) {
        const affectedItems = passwordBuckets.get(pw) ?? [];
        for (const entry of affectedItems) {
          exposed.push({
            itemId: entry.id,
            itemName: entry.name,
            detail: `Found in ${breachCount.toLocaleString()} breached records`
          });
        }
      }

      completed += 1;
      onProgress?.(completed, total);
    }
  }

  const scanned = activeLogins.length;
  let score = 100;
  if (scanned > 0) {
    const penalty =
      exposed.length * 18 +
      reused.length * 8 +
      weak.length * 7 +
      insecure.length * 4;
    score = Math.max(0, Math.min(100, Math.round(100 - penalty / Math.max(1, scanned / 2))));
  }

  return {
    generatedAt: Date.now(),
    scanned,
    weak,
    reused,
    insecure,
    exposed,
    score
  };
}